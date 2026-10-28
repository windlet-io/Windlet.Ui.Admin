<script lang="ts">
	import { onMount } from 'svelte';
	import { toast } from 'svelte-5-french-toast';
	import type { PlatformSetting, PlatformSettings } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import { BRAND } from '#lib/config.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { SETTINGS_HREF } from '#lib/navItems.js';
	import { type Awaited, awaitedFrom, inputOf, outcomeOfSet, parseInput, pendingValue, provenance, SET_WARNING, settled, showValue, unitOf, without } from '#lib/settingsView.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<PlatformSettings>();
	res.rereadOnFacts((fact) => fact.type === 'PlatformSettingSet');
	onSessionReturn(connectLive);

	let drafts = $state<Record<string, string>>({});
	let errors = $state<Record<string, string>>({});
	let awaited = $state<Record<string, Awaited>>({});
	let saving = $state('');
	let asking = $state<{ setting: PlatformSetting; value: number } | null>(null);

	$effect(() => {
		const done = settled(res.data?.settings ?? [], awaited);
		if (done.length === 0) return;
		awaited = without(awaited, done);
		errors = without(errors, done);
		drafts = without(drafts, done);
	});

	function draftOf(setting: PlatformSetting): string {
		return drafts[setting.name] ?? inputOf(setting);
	}

	function parsedOf(setting: PlatformSetting) {
		return parseInput(setting, draftOf(setting));
	}

	function ask(setting: PlatformSetting, value: number | null) {
		if (value === null || value === setting.value) return;
		errors = { ...errors, [setting.name]: '' };
		asking = { setting, value };
	}

	function edit(setting: PlatformSetting, text: string) {
		drafts = { ...drafts, [setting.name]: text };
		errors = { ...errors, [setting.name]: '' };
		awaited = without(awaited, [setting.name]);
	}

	async function send() {
		const wanted = asking;
		asking = null;
		if (!wanted || saving) return;
		const { setting, value } = wanted;
		saving = setting.name;
		try {
			const answer = await fetch(SETTINGS_HREF, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: setting.name, value: String(value) })
			});
			const body = answer.ok ? null : ((await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null);
			const outcome = outcomeOfSet(answer.status, body);
			if (outcome.recheckSession) void recheckSession();
			errors = { ...errors, [setting.name]: outcome.error };
			awaited = outcome.error && outcome.reread ? { ...awaited, [setting.name]: awaitedFrom(setting) } : without(awaited, [setting.name]);
			if (outcome.reread) {
				await res.refresh();
				if (!outcome.error) {
					const { [setting.name]: _, ...rest } = drafts;
					drafts = rest;
					toast.success(`${setting.label}: ${showValue(setting, value)}`);
				}
			}
		} catch {
			errors = { ...errors, [setting.name]: 'The setting could not be changed. Try again in a moment.' };
		} finally {
			saving = '';
		}
	}

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		void res.load(SETTINGS_HREF);
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Settings · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header title="Settings" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(SETTINGS_HREF)} signInBody="The platform's settings are for its admins." />

		{#if res.data}
			<div class="page">
				<p class="intro">What the platform allows every account. A change holds from the moment it is set, with no deploy.</p>
				{#each res.data.settings as setting (setting.name)}
					{@const parsed = parsedOf(setting)}
					{@const pending = pendingValue(setting, drafts[setting.name])}
					<ContentCard title={setting.label} subtitle={setting.description}>
						<div class="setting">
							<div class="now">
								<p class="value">{showValue(setting, setting.value)}</p>
								<p class="meta">{provenance(setting, formatTime)}</p>
								<p class="meta mono">{setting.name}</p>
							</div>
							<form
								class="edit"
								onsubmit={(e) => {
									e.preventDefault();
									ask(setting, pending);
								}}
							>
								<label class="field">
									<span class="field-label">New value</span>
									<span class="input-wrap">
										<input
											type="text"
											inputmode="decimal"
											autocomplete="off"
											value={draftOf(setting)}
											aria-invalid={parsed.error ? 'true' : undefined}
											aria-describedby={`${setting.name}-bounds`}
											disabled={saving === setting.name}
											oninput={(e) => edit(setting, e.currentTarget.value)}
										/>
										{#if unitOf(setting)}<span class="unit">{unitOf(setting)}</span>{/if}
									</span>
								</label>
								<div class="actions">
									<button class="btn-primary" type="submit" disabled={pending === null || saving === setting.name}>{saving === setting.name ? 'Saving…' : 'Save'}</button>
									{#if !setting.is_default && setting.value !== setting.default}
										<button class="btn-secondary" type="button" disabled={saving === setting.name} onclick={() => ask(setting, setting.default)}>Use default</button>
									{/if}
								</div>
							</form>
							<p class="meta" id={`${setting.name}-bounds`}>
								Default {showValue(setting, setting.default)}; between {showValue(setting, setting.minimum)} and {showValue(setting, setting.maximum)}.
							</p>
							{#if parsed.error && draftOf(setting) !== inputOf(setting)}<p class="error" role="alert">{parsed.error}</p>{/if}
							{#if errors[setting.name]}<p class="error" role="alert">{errors[setting.name]}</p>{/if}
						</div>
					</ContentCard>
				{/each}
			</div>
		{/if}
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<ConfirmModal
	show={asking !== null}
	title={asking ? `Set ${asking.setting.label.toLowerCase()} to ${showValue(asking.setting, asking.value)}?` : ''}
	confirmLabel="Set it"
	cancelLabel="Cancel"
	onconfirm={send}
	oncancel={() => (asking = null)}
>
	{SET_WARNING}
</ConfirmModal>

<style>
	.app {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--beta-bar-height, 0px));
		width: 100%;
		background: var(--color-canvas);
		overflow: hidden;
	}

	.content {
		flex: 1;
		padding: 12px;
		overflow-y: auto;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 12px;
		box-sizing: border-box;
	}

	.page {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		max-width: 720px;
		width: 100%;
		margin: 0 auto;
	}

	.intro {
		margin: 0;
		font-size: 0.9rem;
		color: var(--color-text-med);
	}

	.setting {
		display: grid;
		gap: 12px;
	}

	.value {
		margin: 0;
		font-size: 1.5rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.meta {
		margin: 2px 0 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.mono {
		font-family: var(--font-mono);
	}

	.edit {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 8px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 100%;
	}

	.field-label {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.input-wrap {
		display: flex;
		align-items: center;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		background: var(--color-surface-tint);
	}

	.input-wrap:focus-within {
		border-color: var(--color-accent);
	}

	input {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 0;
		background: transparent;
		color: var(--color-text-hi);
		font: inherit;
		outline: none;
	}

	.unit {
		padding: 0 12px;
		color: var(--color-text-med);
		font-size: 0.9rem;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		flex: 1 1 100%;
	}

	.actions button {
		flex: 1 1 120px;
	}

	.error {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 641px) {
		.field {
			flex: 0 1 240px;
		}

		.actions,
		.actions button {
			flex: 0 0 auto;
		}
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
