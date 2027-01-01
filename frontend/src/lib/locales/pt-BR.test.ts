import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { get } from "svelte/store";
import { displayError } from "../error-display";
import { addMessages, init, t } from "svelte-i18n";

function messages(locale: string) {
	const entries = new Map<string, string>();
	function walk(obj: Record<string, unknown>, prefix = "") {
		for (const [key, value] of Object.entries(obj)) {
			if (typeof value === "string") entries.set(prefix + key, value);
			else walk(value as Record<string, unknown>, prefix + key + ".");
		}
	}
	const dir = new URL(`./${locale}/`, import.meta.url);
	for (const file of readdirSync(dir).filter((name) => name.endsWith(".json"))) {
		const catalog = JSON.parse(readFileSync(new URL(file, dir), "utf8"));
		walk(catalog);
		if (locale === "pt-BR") addMessages(locale, catalog);
	}
	return entries;
}

const source = messages("en");
const translated = messages("pt-BR");

// Skip ICU choice delimiters, e.g. the braces around "item" in "=1 {item}".
function variables(text: string) {
	const args = text.replace(/(?:=\d+|other)\s*\{/g, "").matchAll(/\{(\w+)(?=,|\})/g);
	return [...new Set(Array.from(args, (match) => match[1]))].sort();
}

test("Brazilian Portuguese covers every key, variable and HTML tag", () => {
	expect([...translated.keys()].sort()).toEqual([...source.keys()].sort());
	for (const [key, original] of source) {
		const value = translated.get(key)!;
		expect(value.trim(), key).not.toBe("");
		expect(variables(value), key).toEqual(variables(original));
		expect(value.match(/<\/?[a-z][\w-]*(?:\s[^>]*)?\/?>/gi), key).toEqual(original.match(/<\/?[a-z][\w-]*(?:\s[^>]*)?\/?>/gi));
		if (key.endsWith("_example")) expect(value, key).toBe(original);
	}
});

test("pt-BR renders ICU messages and leaves script tokens literal", async () => {
	await init({ initialLocale: "pt-BR", fallbackLocale: "en" });
	const format = get(t);
	for (const [key, message] of translated) {
		const args = variables(message);
		if (!args.length) continue;
		if (key.startsWith("settings.post_upload_script.")) {
			expect(format(key)).toBe(message);
			continue;
		}
		for (const n of [0, 1, 2]) {
			const values = Object.fromEntries(args.map((name) => [name, n]));
			expect(format(key, { values }), key).not.toMatch(/[{}]/);
		}
	}
	const selected = (count: number) => format("dashboard.file_explorer.items_selected", { values: { count } });
	expect(selected(0)).toBe("0 itens selecionados");
	expect(selected(1)).toBe("1 item selecionado");
	expect(selected(2)).toBe("2 itens selecionados");
});

test("pt-BR translates known failures without changing diagnostic values", async () => {
	await init({ initialLocale: "pt-BR", fallbackLocale: "en" });
	const format = get(t);
	expect(displayError("Error: HTTP error! status: 503", format)).toBe("Erro HTTP 503");
	expect(displayError("All NNTP providers are unavailable", format)).toBe("Nenhum provedor NNTP está disponível.");
	const diagnostic = "481 Provider-specific reply";
	const error = "Failed to connect to 1 server(s): host:563. Last error: server 2 (host:563): Connection test failed: authentication failed: " + diagnostic;
	expect(displayError(error, format)).toBe(
		"Falha ao conectar a 1 servidor (host:563). Último erro no servidor 2 (host:563) — Falha na autenticação — " + diagnostic,
	);
	expect(displayError("Error: /media/Teste {01}.mkv", format)).toBe("Error: /media/Teste {01}.mkv");
});
