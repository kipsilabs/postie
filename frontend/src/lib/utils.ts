/**
 * Format file size in bytes to human readable format
 */
export function formatFileSize(bytes: number, locale?: string | null): string {
	const sizes = ["B", "KB", "MB", "GB", "TB"];
	if (bytes === 0) return "0 B";
	const i = Math.floor(Math.log(bytes) / Math.log(1024));
	return `${(bytes / 1024 ** i).toLocaleString(locale ?? undefined, { maximumFractionDigits: 2 })} ${sizes[i]}`;
}

/**
 * Format date string to localized format
 */
export function formatDate(dateString: string, locale?: string | null): string {
	return new Date(dateString).toLocaleString(locale ?? undefined);
}

export function formatElapsed(elapsed: string): string {
	if (!elapsed || elapsed === "—") return "—";

	const hoursMatch = elapsed.match(/(\d+)h/);
	const minutesMatch = elapsed.match(/(\d+)m/);

	const hours = hoursMatch ? parseInt(hoursMatch[1]) : 0;
	const minutes = minutesMatch ? parseInt(minutesMatch[1]) : 0;

	if (hours > 0) {
		return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
	}
	if (minutes > 0) {
		return `${minutes}m`;
	}
	return "< 1m";
}

/**
 * Format time in milliseconds to human readable format (HH:MM:SS or MM:SS)
 */
export function formatTime(ms: number): string {
	if (ms <= 0) return "00:00";

	const totalSeconds = Math.floor(ms / 1000);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;

	if (hours > 0) {
		return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
	}
	return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
}

/**
 * Format upload/download speed in bytes per second to human readable format
 */
export function formatSpeed(bytesPerSecond: number, locale?: string | null): string {
	if (bytesPerSecond <= 0) return "0 MiB/s";

	const digits = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
	const mbPerSecond = bytesPerSecond / (1024 * 1024);

	if (mbPerSecond >= 1024) {
		return `${(mbPerSecond / 1024).toLocaleString(locale ?? undefined, digits)} GiB/s`;
	}

	if (mbPerSecond >= 1) {
		return `${mbPerSecond.toLocaleString(locale ?? undefined, digits)} MiB/s`;
	}

	const kbPerSecond = bytesPerSecond / 1024;
	return `${kbPerSecond.toLocaleString(locale ?? undefined, digits)} KiB/s`;
}

/**
 * Calculate average speed from an array of speed measurements
 */
export function calculateAverageSpeed(speedHistory: number[]): number {
	if (speedHistory.length === 0) return 0;
	const sum = speedHistory.reduce((a, b) => a + b, 0);
	return sum / speedHistory.length;
}

/**
 * Get status color for badges based on status type
 */
export function getStatusColor(
	status: string,
): "yellow" | "green" | "red" | "gray" {
	switch (status) {
		case "pending":
			return "yellow";
		case "complete":
			return "green";
		case "error":
			return "red";
		default:
			return "gray";
	}
}

/**
 * Get daisyUI badge class for queue item status.
 * Returns full class string to avoid Tailwind purge issues with dynamic interpolation.
 */
export function getStatusBadgeClass(status: string): string {
	switch (status) {
		case "pending":
			return "badge-warning";
		case "complete":
			return "badge-success";
		case "error":
			return "badge-error";
		default:
			return "badge-ghost";
	}
}

/**
 * Get daisyUI text color class for queue item status icons.
 */
export function getStatusIconClass(status: string): string {
	switch (status) {
		case "pending":
			return "text-warning-ink";
		case "complete":
			return "text-success";
		case "error":
			return "text-error";
		default:
			return "text-base-content/65";
	}
}

/**
 * Parse duration string to nanoseconds for configuration
 */
export function parseDuration(durationStr: string): number {
	if (!durationStr) return 0;

	const match = durationStr.match(/^(\d+(?:\.\d+)?)(ns|us|µs|ms|s|m|h)$/);
	if (!match) return 0;

	const value = Number.parseFloat(match[1]);
	const unit = match[2];

	switch (unit) {
		case "ns":
			return value;
		case "us":
		case "µs":
			return value * 1000;
		case "ms":
			return value * 1000000;
		case "s":
			return value * 1000000000;
		case "m":
			return value * 60 * 1000000000;
		case "h":
			return value * 3600 * 1000000000;
		default:
			return 0;
	}
}

/**
 * Format duration in milliseconds to compact human-readable format (e.g., "2h 15m", "45m 30s", "12s")
 */
export function formatDuration(ms: number): string {
	const absMs = Math.abs(ms);
	if (absMs < 1000) return "—";
	const totalSeconds = Math.floor(absMs / 1000);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	if (hours > 0) return `${hours}h ${minutes}m`;
	if (minutes > 0) return `${minutes}m ${seconds}s`;
	return `${seconds}s`;
}

/**
 * Debounce function to limit rapid function calls
 */
export function debounce<T extends (...args: unknown[]) => unknown>(
	func: T,
	wait: number,
): (...args: Parameters<T>) => void {
	let timeout: ReturnType<typeof setTimeout>;
	return (...args: Parameters<T>) => {
		clearTimeout(timeout);
		timeout = setTimeout(() => func(...args), wait);
	};
}

