<script lang="ts">
import { availableLocales, locale, setLocale, t } from "$lib/i18n";

// Get current locale
const languageOptions = availableLocales.map((lang) => ({
	value: lang.code,
	name: `${lang.flag} ${lang.name}`,
}));

function changeLanguage(event: Event) {
	const target = event.target as HTMLSelectElement;
	setLocale(target.value);
}
</script>

<select
	id="language-select"
	aria-label={$t("common.nav.language")}
	class="select select-sm w-auto min-w-44 max-sm:w-full"
	value={$locale}
	onchange={changeLanguage}>
	{#each languageOptions as option}
		<option value={option.value}>{option.name}</option>
	{/each}
</select>