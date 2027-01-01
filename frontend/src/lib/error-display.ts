// Localize known API and browser messages only at display time. Keep raw logs,
// provider replies, file names and unknown diagnostics intact.
type Translate = (key: string, options?: { values: Record<string, string | number> }) => string;

const messages = new Map([
	["No client available", "common.errors.client_unavailable"],
	["Desktop only", "common.messages.wails_only_feature"],
	["Tauri is not available", "common.messages.wails_only_feature"],
	["Adding files by path is only available in the desktop app", "common.messages.wails_only_feature"],
	["Arr webhook integration is only available in web mode", "common.errors.web_only"],
	["Upload failed", "common.messages.upload_failed"],
	["Upload cancelled", "common.messages.upload_cancelled"],
	["All NNTP providers are unavailable", "common.errors.no_providers"],
	["Failed to fetch", "common.errors.network"],
	["NetworkError when attempting to fetch resource.", "common.errors.network"],
	["Load failed", "common.errors.network"],
	["WebSocket connection failed", "common.errors.websocket"],
	["connection lost", "common.errors.disconnected"],
	["client closed", "common.errors.client_closed"],
	["timeout", "setup.errors.timeout_title"],
	["Host is required", "common.errors.host"],
	["Port must be between 1 and 65535", "common.errors.port"],
	["at least one server must be configured", "settings.server.no_servers_description"],
	["at least one upload server is required", "common.errors.upload_server"],
	["posting groups are required", "common.errors.groups"],
	["output directory must be specified", "common.errors.output_directory"],
	["not enough disk space to save configuration", "common.errors.disk_space"],
	["duplicate lookup URL must be an HTTP or HTTPS endpoint without embedded credentials", "common.errors.lookup_url"],
	["duplicate lookup timeout must be positive and at most 5m", "common.errors.lookup_timeout"],
]);

export function displayError(raw: string, t: Translate): string {
	if (!raw) return "";
	const text = raw.replace(/^(?:TypeError|Error): /, "").trim();
	const http = /^HTTP error! status: (\d+)$/.exec(text);
	if (http) return t("common.errors.http", { values: { status: http[1] } });
	if (text.startsWith("TimeoutError: ")) return t("setup.errors.timeout_title");

	// The server may wrap the NNTP response in a validation summary.
	const summary = /^Failed to connect to (\d+) server\(s\): (.+)\. Last error: server (\d+) \((.+)\): (.+)$/.exec(text);
	if (summary) {
		const [, count, hosts, number, host, detail] = summary;
		return t("common.errors.server_summary", {
			values: { count: Number(count), hosts, number, host, error: connectionDetail(detail, t) },
		});
	}
	return connectionDetail(text, t, raw);
}

function connectionDetail(text: string, t: Translate, fallback = text): string {
	const detail = text.replace(/^Connection test failed: /, "");
	const key = messages.get(detail);
	if (key) return t(key);
	if (detail === "connection timeout after 30 seconds") return t("common.errors.connection_timeout");
	const response = /^(authentication failed|unexpected response|post rejected|connect): (.+)$/.exec(detail);
	if (response) {
		const [, kind, reason] = response;
		const label = kind === "authentication failed" ? "common.errors.authentication"
			: kind === "unexpected response" ? "common.errors.response"
			: kind === "post rejected" ? "common.errors.rejected" : "common.errors.connection";
		return t(label, { values: { reason } });
	}
	return text === detail ? fallback : detail;
}
