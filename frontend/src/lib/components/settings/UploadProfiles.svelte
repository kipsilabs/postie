<script lang="ts">
import type { config as configType } from "$lib/api/models";
import { t } from "$lib/i18n";

interface Props {
	config: configType.ConfigData;
	saving: boolean;
	onactivate: (name: string | null) => Promise<void>;
}

let { config = $bindable(), saving, onactivate }: Props = $props();
let editing = $state(-1);
let profiles = $derived(config.upload_profiles ?? []);
let profile = $derived(profiles[editing]);
let uploadServers = $derived(
	(config.servers ?? []).filter((server) => server?.host && server.role !== "verify"),
);
let serversByKey = $derived(new Map(uploadServers.map((server) => [providerKey(server), server])));

function providerKey(server: configType.ServerConfig): string {
	const endpoint = `${server.host}:${server.port || 119}`;
	return server.username ? `${endpoint}+${server.username}` : endpoint;
}

function addProfile() {
	editing = profiles.length;
	config.upload_profiles = [...profiles, { name: "", providers: [] }];
}

function renameProfile(name: string) {
	if (!profile) return;
	if (config.active_upload_profile === profile.name) config.active_upload_profile = name || null;
	profile.name = name;
}

function deleteProfile() {
	if (!profile) return;
	if (config.active_upload_profile === profile.name) config.active_upload_profile = null;
	config.upload_profiles = profiles.filter((_, index) => index !== editing);
	editing = -1;
}

function toggleProvider(server: configType.ServerConfig, selected: boolean) {
	if (!profile) return;
	const provider = providerKey(server);
	if (selected) {
		profile.providers.push({ provider, connections: server.max_connections || 10, priority: 0 });
	} else {
		removeProvider(provider);
	}
}

function removeProvider(key: string) {
	if (profile) profile.providers = profile.providers.filter((member) => member.provider !== key);
}
</script>

<fieldset class="mb-4 min-w-0 space-y-3 rounded-(--radius-box) border border-base-300 p-4" disabled={saving}>
	<legend class="px-1 text-sm font-semibold">{$t("settings.upload_profiles.title")}</legend>
	<div class="flex flex-wrap items-end gap-3">
		<div class="w-full sm:w-64">
			<label for="active-upload-profile" class="label text-sm">{$t("settings.upload_profiles.active")}</label>
			<select
				id="active-upload-profile"
				class="select select-sm w-full"
				value={config.active_upload_profile ?? ""}
				onchange={(event) => {
					const name = event.currentTarget.value || null;
					event.currentTarget.value = config.active_upload_profile ?? "";
					void onactivate(name);
				}}
			>
				<option value="">{$t("settings.upload_profiles.default")}</option>
				{#each profiles as item}
					{#if item.name}
						<option value={item.name}>{item.name}</option>
					{/if}
				{/each}
			</select>
		</div>
		<div class="w-full sm:w-52">
			<label for="edit-upload-profile" class="label text-sm">{$t("settings.upload_profiles.edit")}</label>
			<select id="edit-upload-profile" class="select select-sm w-full" bind:value={editing}>
				<option value={-1}>{$t("settings.upload_profiles.choose")}</option>
				{#each profiles as item, index}
					<option value={index}>{item.name || $t("settings.upload_profiles.untitled")}</option>
				{/each}
			</select>
		</div>
		<button type="button" class="btn btn-sm" onclick={addProfile} disabled={uploadServers.length === 0}>
			{$t("settings.upload_profiles.add")}
		</button>
	</div>
	<p class="settings-row-desc">{$t("settings.upload_profiles.description")}</p>

	{#if profile}
		<div class="space-y-3 border-t border-base-300 pt-3">
			<div class="flex flex-wrap items-end gap-3">
				<div class="w-full sm:w-52">
					<label for="upload-profile-name" class="label text-sm">{$t("settings.upload_profiles.name")}</label>
					<input
						id="upload-profile-name"
						class="input input-sm w-full"
						value={profile.name}
						onchange={(event) => {
							renameProfile(event.currentTarget.value.trim());
							event.currentTarget.value = profile.name;
						}}
					/>
				</div>
				<button type="button" class="btn btn-sm btn-ghost text-error" onclick={deleteProfile}>
					{$t("settings.upload_profiles.delete")}
				</button>
			</div>
			<p class="settings-row-desc">{$t("settings.upload_profiles.priority_help")}</p>
			<ul class="divide-y divide-base-300">
				{#each serversByKey as [key, server] (key)}
					{@const member = profile.providers.find((item) => item.provider === key)}
					<li class="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
						<label class="flex min-w-0 grow items-center gap-2 text-sm">
							<input
								type="checkbox"
								class="checkbox checkbox-sm"
								checked={!!member}
								onchange={(event) => toggleProvider(server, event.currentTarget.checked)}
							/>
							<span class="[overflow-wrap:anywhere]">{server.name ? `${server.name} (${key})` : key}</span>
							{#if server.enabled === false}
								<span class="text-base-content/60">{$t("settings.upload_profiles.disabled")}</span>
							{/if}
						</label>
						{#if member}
							<label class="flex items-center gap-2 text-sm">
								{$t("settings.upload_profiles.connections")}
								<input type="number" min="1" step="1" class="input input-sm w-20" bind:value={member.connections} />
							</label>
							<label class="flex items-center gap-2 text-sm">
								{$t("settings.upload_profiles.priority")}
								<input type="number" min="0" step="1" class="input input-sm w-20" bind:value={member.priority} />
							</label>
						{/if}
					</li>
				{/each}
				{#each profile.providers.filter((item) => !serversByKey.has(item.provider)) as member (member.provider)}
					<li class="flex flex-wrap items-center gap-2 py-2">
						<label class="flex items-center gap-2 text-sm text-error">
							<input type="checkbox" class="checkbox checkbox-sm" checked onchange={() => removeProvider(member.provider)} />
							{member.provider} · {$t("settings.upload_profiles.unavailable")}
						</label>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</fieldset>
