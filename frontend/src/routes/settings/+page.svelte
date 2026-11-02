<script lang="ts">
	import { onMount } from 'svelte';
	import { toast } from 'svelte-5-french-toast';
	import type { PlatformSetting, PlatformSettings } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { BRAND } from '#lib/config.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { SETTINGS_HREF } from '#lib/navItems.js';
	import { answered, awaitedFrom, boundsOf, categoriesOf, edited, type Edits, inputOf, NO_EDITS, outcomeOfSet, parseInput, pendingValue, provenance, SET_WARNING, type SettingValue, settle, showValue, unitOf } from '#lib/settingsView.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<PlatformSettings>();
	res.rereadOnFacts((fact) => fact.type === 'PlatformSettingSet');
	onSessionReturn(connectLive);

	const categories = $derived(categoriesOf(res.data?.settings ?? []));
	let chosen = $state('');
	const tab = $derived(chosen || categories[0]?.id || '');
	let edits = $state<Edits>(NO_EDITS);
	let saving = $state('');
	let asking = $state<{ setting: PlatformSetting; value: SettingValue } | null>(null);

	$effect(() => {
		const next = settle(edits, res.data?.settings ?? []);
		if (next !== edits) edits = next;
	});

	function draftOf(setting: PlatformSetting): string {
		return edits.drafts[setting.name] ?? inputOf(setting);
	}

	function parsedOf(setting: PlatformSetting) {
		return parseInput(setting, draftOf(setting));
	}

	function ask(setting: PlatformSetting, value: SettingValue | null) {
		if (value === null || value === setting.value) return;
		asking = { setting, value };
	}

	function edit(setting: PlatformSetting, text: string) {
		edits = edited(edits, setting.name, text);
	}

	async function send() {
		const wanted = asking;
		asking = null;
		if (!wanted || saving) return;
		const { setting, value } = wanted;
		saving = setting.name;
		const sentFrom = awaitedFrom(res.data?.settings.find((s) => s.name === setting.name) ?? setting);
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
			if (outcome.error) edits = answered(edits, setting.name, outcome, sentFrom);
			if (outcome.reread) await res.refresh();
			if (!outcome.error) {
				edits = answered(edits, setting.name, outcome, sentFrom);
				toast.success(`${setting.label}: ${showValue(setting, value)}`);
			}
		} catch {
			edits = answered(edits, setting.name, { error: 'The setting could not be changed. Try again in a moment.', reread: false }, sentFrom);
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

{#snippet settingCard(setting: PlatformSetting)}
	{@const parsed = parsedOf(setting)}
	{@const pending = pendingValue(setting, edits.drafts[setting.name])}
	{@const busy = saving === setting.name}
	<ContentCard title={setting.label} subtitle={setting.description}>
		<form
			class="row"
			onsubmit={(e) => {
				e.preventDefault();
				ask(setting, pending);
			}}
		>
			<label class="field" class:wide={setting.kind === 'text' && setting.list}>
				<span class="field-label">Value</span>
				<span class="input-wrap">
					{#if setting.kind === 'text' && setting.list}
						<textarea rows="5" autocomplete="off" spellcheck="false" value={draftOf(setting)} aria-invalid={parsed.error ? 'true' : undefined} aria-describedby={`${setting.name}-about`} disabled={busy} oninput={(e) => edit(setting, e.currentTarget.value)}></textarea>
					{:else}
						<input
							type="text"
							inputmode={setting.kind === 'text' ? 'text' : 'decimal'}
							autocomplete="off"
							value={draftOf(setting)}
							aria-invalid={parsed.error ? 'true' : undefined}
							aria-describedby={`${setting.name}-about`}
							disabled={busy}
							oninput={(e) => edit(setting, e.currentTarget.value)}
						/>
					{/if}
					{#if unitOf(setting)}<span class="unit">{unitOf(setting)}</span>{/if}
				</span>
			</label>
			<div class="actions">
				<button class="btn-primary" type="submit" disabled={pending === null || busy}>{busy ? 'Saving…' : 'Set'}</button>
				{#if !setting.is_default && setting.value !== setting.default}
					<button class="btn-secondary" type="button" disabled={busy} onclick={() => ask(setting, setting.default)}>Use default</button>
				{/if}
			</div>
			<p class="meta" id={`${setting.name}-about`}>
				{#if setting.kind === 'number'}Default {showValue(setting, setting.default)}, {boundsOf(setting)}.{:else if !setting.list}Default {setting.default}.{/if}
				{provenance(setting, formatTime)}
			</p>
			{#if parsed.error && draftOf(setting) !== inputOf(setting)}<p class="error" role="alert">{parsed.error}</p>{/if}
			{#if edits.errors[setting.name]}<p class="error" role="alert">{edits.errors[setting.name]}</p>{/if}
		</form>
	</ContentCard>
{/snippet}

<div class="app">
	<Header title="Settings" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(SETTINGS_HREF)} signInBody="The platform's settings are for its admins." />

		{#if res.data}
			<div class="page">
				<ContentCard title="Platform settings" subtitle="What the platform allows every account. A change holds from the moment it is set, with no deploy.">
					<Tabs tabs={categories.map(({ id, label }) => ({ id, label }))} bind:active={() => tab, (id) => (chosen = id)} label="Settings" />
					{#each categories as category (category.id)}
						<div id={`panel-${category.id}`} class="tab-pane" class:one={category.settings.length === 1} role="tabpanel" aria-labelledby={`tab-${category.id}`} hidden={tab !== category.id}>
							{#each category.settings as setting (setting.name)}
								{@render settingCard(setting)}
							{/each}
						</div>
					{/each}
				</ContentCard>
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
		max-width: 1040px;
		width: 100%;
		margin: 0 auto;
	}

	.tab-pane {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		padding-top: 12px;
	}

	.tab-pane[hidden] {
		display: none;
	}

	.tab-pane :global(.card) {
		display: flex;
		flex-direction: column;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 8px;
		margin-top: auto;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 160px;
		min-width: 0;
	}

	.field.wide {
		flex-basis: 100%;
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

	input,
	textarea {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 0;
		background: transparent;
		color: var(--color-text-hi);
		font: inherit;
		outline: none;
	}

	textarea {
		font-family: var(--font-mono);
		resize: vertical;
		overflow-wrap: anywhere;
	}

	.unit {
		padding: 0 12px;
		color: var(--color-text-med);
		font-size: 0.9rem;
		white-space: nowrap;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		flex: 0 0 auto;
	}

	.meta {
		flex: 1 1 100%;
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.error {
		flex: 1 1 100%;
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 641px) {
		.tab-pane:not(.one) {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
