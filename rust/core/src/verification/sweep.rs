//! The first check of uploaded files: stream each manifest and STAT every article through a
//! sliding window, persisting only the misses. Several files are swept at once; they all draw from
//! the stater's shared in-flight limit, so this adds overlap, not load.

use std::io;

use futures_util::stream::{self, FuturesUnordered, StreamExt};
use tokio_util::sync::CancellationToken;

use super::{LiveGuard, Result, Service, VerifyError, file_name, log};
use crate::manifest::{ArticleRecord, ManifestError, Reader};
use crate::transferstore::{self as ts, TransferFile, VerificationFailure};

/// Files swept concurrently. Small files rarely fill the STAT window on their own.
const FILE_PARALLELISM: usize = 4;
/// Results between live progress updates.
const PROGRESS_EVERY: i64 = 64;

/// Why a sweep stopped before checking every article.
enum Stop {
    Canceled,
    /// Unreadable manifest content: back off, spending the file's check budget.
    Manifest(String),
    /// Every STAT failed, so the server state is unknown: retry later without spending budget
    /// (a silent server is not proof of loss, the same rule the failure rechecks follow).
    Unanswered(String),
}

#[derive(Default)]
struct SweepResult {
    unresolved: Vec<ArticleRecord>,
    check_errors: i64,
    last_check_error: String,
}

impl Service {
    /// First check for every file whose check is due, up to `limit`, [`FILE_PARALLELISM`] at a
    /// time. A failure on one file is logged and does not abort the batch. Returns the number
    /// verified.
    pub async fn verify_due_files(
        &self,
        cancel: &CancellationToken,
        now: chrono::DateTime<chrono::Utc>,
        limit: i64,
    ) -> Result<usize> {
        let due = self.store.list_due_files(now, limit)?;
        let processed = stream::iter(due)
            .map(|tf| async move {
                match self.verify_file(cancel, &tf).await {
                    Ok(()) => 1,
                    Err(VerifyError::Canceled) => 0,
                    Err(e) => {
                        log(&format!(
                            "verify file failed: transfer={} file={} error={e}",
                            tf.transfer_id, tf.file_id
                        ));
                        0
                    }
                }
            })
            .buffer_unordered(FILE_PARALLELISM)
            .fold(0usize, |n, ok| async move { n + ok })
            .await;
        if cancel.is_cancelled() {
            return Err(VerifyError::Canceled);
        }
        Ok(processed)
    }

    /// STATs every article of a file's manifest and persists only the misses. No misses: verified.
    /// Otherwise `verifying`, with the misses left for `process_due_failures`.
    pub async fn verify_file(&self, cancel: &CancellationToken, tf: &TransferFile) -> Result<()> {
        let mut reader = match Reader::open(std::path::Path::new(&tf.manifest_path)) {
            Ok(r) => r,
            Err(ManifestError::Open(e)) if e.kind() == io::ErrorKind::NotFound => {
                // The manifest will never come back: fail the file instead of retrying forever, or
                // the completed item stays pending_verification across restarts (issue #168).
                return self
                    .fail_file_terminally(tf, &format!("manifest missing: {e}"))
                    .await;
            }
            Err(e) => return self.defer_file_check(tf, &e.to_string()).await,
        };
        crate::logx::info(
            "Verifying upload: checking every article is on the server",
            &[
                ("file", file_name(&tf.source_path).into()),
                ("articles", tf.article_count.into()),
            ],
        );
        let result = match self.sweep(cancel, tf, &mut reader).await {
            Ok(m) => m,
            Err(Stop::Canceled) => return Err(VerifyError::Canceled),
            Err(Stop::Manifest(e)) => return self.defer_file_check(tf, &e).await,
            Err(Stop::Unanswered(e)) => return self.retry_unanswered(tf, &e),
        };
        if result.unresolved.is_empty() {
            self.store.set_verification_state(
                &tf.transfer_id,
                &tf.file_id,
                ts::STATE_VERIFIED,
                None,
                "",
            )?;
            crate::logx::info(
                "File verified: every article is on the server",
                &[
                    ("file", file_name(&tf.source_path).into()),
                    ("articles", tf.article_count.into()),
                ],
            );
            self.finalize_transfer(&tf.transfer_id).await;
            return Ok(());
        }
        self.record_misses(tf, &result)
    }

    /// Checks every record, keeping up to the stater's window of STATs in flight. Articles the
    /// early checker already confirmed are counted without a STAT. A STAT error counts as missing
    /// (the per-failure recheck re-validates before spending any budget), unless every STAT failed:
    /// then the server state is unknown and the whole file is retried later instead of flooding the
    /// failure table with one row per article.
    async fn sweep(
        &self,
        cancel: &CancellationToken,
        tf: &TransferFile,
        reader: &mut Reader,
    ) -> std::result::Result<SweepResult, Stop> {
        let live = LiveGuard {
            live: &self.live,
            key: (tf.transfer_id.clone(), tf.file_id.clone()),
        };
        live.set(0, 0);
        // The early queue can drop a notification. The transfer completion timestamp is
        // a conservative deadline for any article whose early check did not confirm it.
        let fallback_due = self.early.as_ref().and(tf.posted_at).and_then(|posted| {
            let wait = (posted + self.cfg.propagation_delay - self.now())
                .to_std()
                .unwrap_or_default();
            (!wait.is_zero()).then(|| tokio::time::Instant::now() + wait)
        });
        let window = self.stater.window().max(1);
        let mut inflight = FuturesUnordered::new();
        let mut result = SweepResult::default();
        let (mut checked, mut answered) = (0i64, 0i64);
        let mut exhausted = false;
        let mut reported = 0i64;
        loop {
            while !exhausted && inflight.len() < window {
                if cancel.is_cancelled() {
                    return Err(Stop::Canceled);
                }
                match reader.next_record() {
                    Ok(Some(rec)) => {
                        let early = self.early.as_deref();
                        let pending = early.is_some_and(|e| e.is_pending(&rec.message_id));
                        if !pending && early.is_some_and(|e| e.take_confirmed(&rec.message_id)) {
                            checked += 1;
                            answered += 1;
                            continue;
                        }
                        let stater = &self.stater;
                        inflight.push(async move {
                            // posted moments ago: its own check is due soon, wait for it rather
                            // than STAT before the propagation delay has passed
                            if pending
                                && let Some(e) = early
                                && e.settle(&rec.message_id).await
                            {
                                return (rec, Ok(false));
                            }
                            if let Some(due) = fallback_due
                                && due > tokio::time::Instant::now()
                            {
                                tokio::time::sleep_until(due).await;
                            }
                            let r = stater.stat(&rec.message_id).await;
                            (rec, r)
                        });
                    }
                    Ok(None) => exhausted = true,
                    // unreadable or corrupt content: back off (and eventually terminalize)
                    Err(e) => return Err(Stop::Manifest(e.to_string())),
                }
            }
            // also once every record is read: confirmed articles are counted without a STAT, and the
            // sweep may now wait a while on the last ones still being checked during upload
            if checked - reported >= PROGRESS_EVERY || (exhausted && checked != reported) {
                live.set(checked, result.unresolved.len() as i64);
                reported = checked;
            }
            let next = tokio::select! {
                () = cancel.cancelled() => return Err(Stop::Canceled),
                r = inflight.next() => r,
            };
            let Some((rec, r)) = next else { break };
            checked += 1;
            match r {
                Ok(false) => answered += 1,
                Ok(true) => {
                    answered += 1;
                    result.unresolved.push(rec);
                }
                Err(e) => {
                    result.check_errors += 1;
                    result.last_check_error = e;
                    result.unresolved.push(rec);
                }
            }
        }
        if answered == 0 && result.check_errors > 0 {
            return Err(Stop::Unanswered(format!(
                "every STAT check failed ({} articles): {}",
                result.check_errors, result.last_check_error,
            )));
        }
        result.unresolved.sort_by_key(|r| r.index);
        Ok(result)
    }

    /// Reschedules the first check after the base backoff, keeping the file `uploaded` and its
    /// check-attempt count untouched.
    fn retry_unanswered(&self, tf: &TransferFile, cause: &str) -> Result<()> {
        let next = self.now() + self.cfg.deferred_backoff;
        log(&format!(
            "check postponed, no STAT answered: transfer={} file={} next_check_at={next} error={cause}",
            tf.transfer_id, tf.file_id
        ));
        self.store.set_verification_state(
            &tf.transfer_id,
            &tf.file_id,
            ts::STATE_UPLOADED,
            Some(next),
            cause,
        )?;
        Ok(())
    }

    /// Persists a sweep's misses for durable re-posting/rechecking and leaves the file `verifying`.
    fn record_misses(&self, tf: &TransferFile, result: &SweepResult) -> Result<()> {
        let now = self.now();
        let next = now + self.cfg.propagation_delay;
        let failures: Vec<VerificationFailure> = result
            .unresolved
            .iter()
            .map(|rec| VerificationFailure {
                transfer_id: tf.transfer_id.clone(),
                file_id: tf.file_id.clone(),
                article_index: rec.index,
                message_id: rec.message_id.clone(),
                groups: rec.groups.clone(),
                state: ts::FAILURE_PENDING.into(),
                next_attempt_at: next,
                ..Default::default()
            })
            .collect();
        // one transaction instead of a commit per missing article, off the async worker thread
        crate::blocking::in_place(|| self.store.add_failures(&failures))?;
        crate::logx::warn(
            "Some articles could not be confirmed after upload",
            &[
                ("file", file_name(&tf.source_path).into()),
                ("transfer", tf.transfer_id.clone().into()),
                (
                    "missing",
                    (result.unresolved.len() as i64 - result.check_errors).into(),
                ),
                ("statErrors", result.check_errors.into()),
                ("lastStatError", result.last_check_error.clone().into()),
                (
                    "secondsSinceUpload",
                    tf.posted_at
                        .map(|posted| (now - posted).num_seconds())
                        .into(),
                ),
                ("articles", tf.article_count.into()),
            ],
        );
        self.store.set_verification_state(
            &tf.transfer_id,
            &tf.file_id,
            ts::STATE_VERIFYING,
            Some(next),
            "",
        )?;
        Ok(())
    }
}
