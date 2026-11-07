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
	import { MENU_HREF, SETTINGS_HREF } from '#lib/navItems.js';
	import {
		ACCOUNT_ID_ERROR,
		accountIdOf,
		accountProvenance,
		type Asked,
		askedTitle,
		askedWarning,
		answered,
		freeTabId,
		groupsOf,
		labelIn,
		shownGroupOf,
		type SettingGroup,
		awaitedFrom,
		boundsOf,
		categoriesOf,
		edited,
		type Edits,
		inputOf,
		NO_EDITS,
		outcomeOfSet,
		parseInput,
		pendingValue,
		PLATFORMS,
		provenance,
		hasSizesScope,
		SIZES_SCOPE,
		SET_WARNING,
		type SettingValue,
		settle,
		showValue,
		unitOf
	} from '#lib/settingsView.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<PlatformSettings>();
	res.rereadOnFacts((fact) => fact.type === 'PlatformSettingSet' || fact.type === 'AccountSettingSet');
	onSessionReturn(connectLive);

	const categories = $derived(categoriesOf(res.data?.settings ?? []));
	const ACCOUNT_TAB = $derived(freeTabId('one-account', categories.map((c) => c.id)));
	const tabs = $derived([...categories.map(({ id, label }) => ({ id, label })), { id: ACCOUNT_TAB, label: 'One account' }]);
	let chosen = $state('');
	const tab = $derived(chosen || categories[0]?.id || '');
	let edits = $state<Edits>(NO_EDITS);
	let accountEdits = $state<Edits>(NO_EDITS);
	let accountInput = $state('');
	let saving = $state('');
	let asking = $state<Asked | null>(null);
	const shownAccount = $derived(res.data?.account ?? null);
	let readPath = $state(SETTINGS_HREF);
	let accountError = $state('');
	let editsFor = $state<string | null>(null);
	let opened = $state<Record<string, boolean>>({});
	let groupChosen = $state<Record<string, string>>({});

	function toggle(id: string) {
		opened = { ...opened, [id]: !opened[id] };
	}

	$effect(() => {
		const id = shownAccount?.id ?? null;
		if (id !== editsFor) {
			editsFor = id;
			accountEdits = NO_EDITS;
		}
	});

	$effect(() => {
		const next = settle(edits, res.data?.settings ?? []);
		if (next !== edits) edits = next;
	});

	$effect(() => {
		const next = settle(accountEdits, shownAccount?.settings ?? []);
		if (next !== accountEdits) accountEdits = next;
	});

	function editsOf(account: string | null): Edits {
		return account ? accountEdits : edits;
	}

	function setEdits(account: string | null, next: Edits) {
		if (!account) edits = next;
		else if (account === shownAccount?.id) accountEdits = next;
	}

	function draftOf(setting: PlatformSetting, account: string | null): string {
		return editsOf(account).drafts[setting.name] ?? inputOf(setting);
	}

	function parsedOf(setting: PlatformSetting, account: string | null) {
		return parseInput(setting, draftOf(setting, account));
	}

	function ask(setting: PlatformSetting, value: SettingValue | null, account: string | null) {
		if (value === null || (value === setting.value && !(account && setting.is_default))) return;
		asking = { setting, value, account };
	}

	function edit(setting: PlatformSetting, text: string, account: string | null) {
		setEdits(account, edited(editsOf(account), setting.name, text));
	}

	function showAccount() {
		if (saving || res.loading) return;
		const typed = accountInput.trim();
		const id = typed ? accountIdOf(typed) : null;
		accountError = typed && !id ? ACCOUNT_ID_ERROR : '';
		if (accountError) return;
		readPath = id ? `${SETTINGS_HREF}?account=${encodeURIComponent(id)}` : SETTINGS_HREF;
		void res.load(readPath);
	}

	async function send() {
		const wanted = asking;
		asking = null;
		if (!wanted || saving) return;
		const { setting, value, account } = wanted;
		saving = account ? `${account}/${setting.name}` : setting.name;
		const held = account ? shownAccount?.settings : res.data?.settings;
		const sentFrom = awaitedFrom(held?.find((s) => s.name === setting.name) ?? setting);
		try {
			const answer = await fetch(SETTINGS_HREF, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: setting.name, value: String(value), account: account ?? undefined })
			});
			const body = answer.ok ? null : ((await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null);
			const outcome = outcomeOfSet(answer.status, body);
			if (outcome.recheckSession) void recheckSession();
			if (outcome.error) setEdits(account, answered(editsOf(account), setting.name, outcome, sentFrom));
			if (outcome.reread) await res.refresh();
			if (!outcome.error) {
				setEdits(account, answered(editsOf(account), setting.name, outcome, sentFrom));
				const shown = account && value === PLATFORMS ? "the platform's" : showValue(setting, value);
				toast.success(account ? `${account}: ${setting.label}, ${shown}` : `${setting.label}: ${shown}`);
			}
		} catch {
			setEdits(account, answered(editsOf(account), setting.name, { error: 'The setting could not be changed. Try again in a moment.', reread: false }, sentFrom));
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

{#snippet infoButton(id: string, about: string)}
	<button class="info" type="button" aria-label={`About ${about}`} aria-expanded={opened[id] === true} aria-controls={id} title={`About ${about}`} onclick={() => toggle(id)}>
		<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
			<circle cx="10" cy="10" r="8.25" fill="none" stroke="currentColor" stroke-width="1.5" />
			<line x1="10" y1="9" x2="10" y2="14.25" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
			<circle cx="10" cy="5.9" r="1.15" fill="currentColor" />
		</svg>
	</button>
{/snippet}

{#snippet settingCard(setting: PlatformSetting, account: string | null, group: SettingGroup | null = null)}
	{@const held = editsOf(account)}
	{@const parsed = parsedOf(setting, account)}
	{@const pending = pendingValue(setting, held.drafts[setting.name], account !== null)}
	{@const sending = saving === (account ? `${account}/${setting.name}` : setting.name)}
	{@const busy = saving !== '' || (account !== null && (res.loading || res.error !== ''))}
	{@const about = `${account ? 'own-' : ''}${setting.name}-about`}
	{@const title = labelIn(setting, group)}
	{@const info = `${about}-info`}
	<ContentCard {title}>
		{#snippet actions()}{@render infoButton(info, title)}{/snippet}
		<div class="info-text" id={info} hidden={opened[info] !== true}>
			{#if setting.description}<p>{setting.description}</p>{/if}
			<p class="meta" id={about}>
				{#if account && setting.kind === 'number'}The platform's {showValue(setting, setting.default)}, {boundsOf(setting)}.{:else if setting.kind === 'number'}Default {showValue(setting, setting.default)}, {boundsOf(setting)}.{:else if !setting.list}Default {setting.default}.{/if}
				{account ? accountProvenance(setting, formatTime) : provenance(setting, formatTime)}
			</p>
		</div>
		<form
			class="row"
			onsubmit={(e) => {
				e.preventDefault();
				ask(setting, pending, account);
			}}
		>
			<label class="field" class:wide={setting.kind === 'text' && setting.list}>
				<span class="field-label">Value</span>
				<span class="input-wrap">
					{#if setting.kind === 'text' && setting.list}
						<textarea rows="5" autocomplete="off" spellcheck="false" value={draftOf(setting, account)} aria-invalid={parsed.error ? 'true' : undefined} aria-describedby={about} disabled={busy} oninput={(e) => edit(setting, e.currentTarget.value, account)}></textarea>
					{:else}
						<input
							type="text"
							inputmode={setting.kind === 'text' ? 'text' : 'decimal'}
							autocomplete="off"
							value={draftOf(setting, account)}
							aria-invalid={parsed.error ? 'true' : undefined}
							aria-describedby={about}
							disabled={busy}
							oninput={(e) => edit(setting, e.currentTarget.value, account)}
						/>
					{/if}
					{#if unitOf(setting)}<span class="unit">{unitOf(setting)}</span>{/if}
				</span>
			</label>
			<div class="actions">
				<button class="btn-primary" type="submit" disabled={pending === null || busy}>{sending ? 'Saving…' : 'Set'}</button>
				{#if account && !setting.is_default}
					<button class="btn-secondary" type="button" disabled={busy} onclick={() => ask(setting, PLATFORMS, account)}>Use the platform's</button>
				{:else if !account && !setting.is_default && setting.value !== setting.default}
					<button class="btn-secondary" type="button" disabled={busy} onclick={() => ask(setting, setting.default, null)}>Use default</button>
				{/if}
			</div>
			{#if parsed.error && draftOf(setting, account) !== inputOf(setting)}<p class="error" role="alert">{parsed.error}</p>{/if}
			{#if held.errors[setting.name]}<p class="error" role="alert">{held.errors[setting.name]}</p>{/if}
		</form>
	</ContentCard>
{/snippet}

<div class="app">
	<Header title="Settings" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(readPath)} signInBody="The platform's settings are for its admins." />

		{#if res.data}
			<div class="page">
				<ContentCard title="Platform settings" subtitle="What the platform allows every account. A change holds from the moment it is set, with no deploy.">
					<Tabs {tabs} bind:active={() => tab, (id) => (chosen = id)} label="Settings" />
					{#each categories as category (category.id)}
						{@const grouped = groupsOf(category)}
						{@const shownGroup = shownGroupOf(grouped, groupChosen[category.id])}
						<div id={`panel-${category.id}`} class="tab-pane" class:one={category.settings.length === 1} class:grouped={grouped.groups.length > 0} role="tabpanel" aria-labelledby={`tab-${category.id}`} hidden={tab !== category.id}>
							{#if hasSizesScope(category.label)}
								{@const scopeId = `${category.id}-scope`}
								<div class="scope-row">
									<span class="scope-title">How these reach orders</span>
									{@render infoButton(scopeId, `how the ${category.label.toLowerCase()} settings reach orders`)}
								</div>
								<p class="scope" id={scopeId} hidden={opened[scopeId] !== true}>{SIZES_SCOPE} <a href={MENU_HREF}>Open the Menu page</a>.</p>
							{/if}
							{#if grouped.groups.length === 0}
								{#each category.settings as setting (setting.name)}
									{@render settingCard(setting, null)}
								{/each}
							{:else}
								{#if grouped.loose.length > 0}
									<div class="cards">
										{#each grouped.loose as setting (setting.name)}
											{@render settingCard(setting, null)}
										{/each}
									</div>
								{/if}
								<div class="groups">
									<Tabs tabs={grouped.groups.map(({ id, label }) => ({ id, label }))} bind:active={() => shownGroup, (id) => (groupChosen = { ...groupChosen, [category.id]: id })} label={`${category.label} by size`} inAddress={false} />
									{#each grouped.groups as group (group.id)}
										<div id={`panel-${group.id}`} class="cards" class:one={group.settings.length === 1} role="tabpanel" aria-labelledby={`tab-${group.id}`} hidden={shownGroup !== group.id}>
											{#each group.settings as setting (setting.name)}
												{@render settingCard(setting, null, group)}
											{/each}
										</div>
									{/each}
								</div>
							{/if}
						</div>
					{/each}
					<div id={`panel-${ACCOUNT_TAB}`} class="tab-pane one" role="tabpanel" aria-labelledby={`tab-${ACCOUNT_TAB}`} hidden={tab !== ACCOUNT_TAB}>
						<ContentCard title="A value of its own for one account" subtitle="Give one account its own value of a setting, such as a larger registry quota for a client whose images need more. Every other account keeps the platform's.">
							<form
								class="row"
								onsubmit={(e) => {
									e.preventDefault();
									showAccount();
								}}
							>
								<label class="field">
									<span class="field-label">Account</span>
									<span class="input-wrap"><input type="text" autocomplete="off" spellcheck="false" disabled={saving !== '' || res.loading} bind:value={accountInput} /></span>
								</label>
								<div class="actions"><button class="btn-secondary" type="submit" disabled={saving !== '' || res.loading}>Show</button></div>
							</form>
							{#if accountError}<p class="error refused" role="alert">{accountError}</p>{:else if res.data.refused}<p class="error refused" role="alert">{res.data.refused}</p>{/if}
						</ContentCard>
						{#if shownAccount}
							{#key shownAccount.id}
								<h3 class="account mono">{shownAccount.id}</h3>
								{#each shownAccount.settings as setting (setting.name)}
									{@render settingCard(setting, shownAccount.id)}
								{/each}
							{/key}
						{/if}
					</div>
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
	title={asking ? askedTitle(asking) : ''}
	confirmLabel="Set it"
	cancelLabel="Cancel"
	onconfirm={send}
	oncancel={() => (asking = null)}
>
	{asking ? askedWarning(asking) : SET_WARNING}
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
		align-items: start;
		padding-top: 12px;
	}

	.scope {
		grid-column: 1 / -1;
		margin: 0;
		font-size: 0.875rem;
		color: var(--color-text-med);
	}

	.tab-pane[hidden],
	.cards[hidden],
	.info-text[hidden],
	.scope[hidden] {
		display: none;
	}

	.tab-pane.grouped {
		grid-template-columns: minmax(0, 1fr);
	}

	.cards {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		align-items: start;
	}

	.groups {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.scope-row {
		grid-column: 1 / -1;
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 0.875rem;
		color: var(--color-text-med);
	}

	.info {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		margin: -8px -8px -8px 0;
		border-radius: 50%;
		color: var(--color-text-med);
	}

	.info:hover,
	.info[aria-expanded='true'] {
		color: var(--color-accent);
		background: var(--color-surface-subtle);
	}

	.info-text {
		margin: 0 0 10px;
		font-size: 0.8rem;
		color: var(--color-text-med);
		overflow-wrap: anywhere;
	}

	.info-text p {
		margin: 0 0 6px;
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

	.refused {
		margin-top: 8px;
	}

	.account {
		margin: 4px 0 0;
		font-size: 0.95rem;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.mono {
		font-family: var(--font-mono);
	}

	@media (min-width: 641px) {
		.tab-pane:not(.one):not(.grouped),
		.cards:not(.one) {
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
