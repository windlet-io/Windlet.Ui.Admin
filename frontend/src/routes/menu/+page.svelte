<script lang="ts">
	import { onMount, tick, untrack } from 'svelte';
	import { toast } from 'svelte-5-french-toast';
	import { page } from '$app/state';
	import type { MenuOffers } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import { BRAND } from '#lib/config.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import {
		acceptedBy,
		checkMenu,
		cleanDeviceName,
		deviceNamesOf,
		COMPUTE_APIS,
		draftsOf,
		type DroppedOffer,
		droppedText,
		type Errors,
		type FilterDraft,
		filtersChanged,
		hourRange,
		isCardsFact,
		type MenuDrafts,
		newFilter,
		newOffer,
		type OfferDraft,
		offersChanged,
		OFFERS_WARNING,
		outcomeOfSave,
		reconcile,
		scrollFor,
		setAtText,
		showRange,
		unsoldRows,
		withDeviceName,
		withoutDeviceName
	} from '#lib/menuView.js';
	import { MENU_HREF } from '#lib/navItems.js';
	import { connectLive, live } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<MenuOffers>();
	res.rereadOnFacts(isCardsFact, true);
	res.rereadOnChange(() => deviceNamesOf(live.readings), true);
	onSessionReturn(connectLive);

	const EMPTY: MenuDrafts = { offers: [], filters: [] };
	const API_LABEL: Record<string, string> = { cuda: 'CUDA', rocm: 'ROCm' };

	const base = $derived(res.data ? draftsOf(res.data) : null);
	let drafts = $state<MenuDrafts>(EMPTY);
	let begun = $state<MenuDrafts>(EMPTY);
	let edited = $state(false);
	let stale = $state(false);
	let saving = $state(false);
	let asking = $state(false);
	let error = $state('');
	let dropped = $state<DroppedOffer[]>([]);
	let made = 0;
	let scrolledFor = '';
	let nameInputs = $state<Record<string, string>>({});
	let addTo = $state<Record<string, string>>({});

	const currency = $derived(res.data?.currency ?? '');
	const check = $derived(base ? checkMenu(drafts, base) : null);
	const asked = $derived(cleanDeviceName(page.url.searchParams.get('add')));
	const rows = $derived(res.data ? unsoldRows(res.data.unsold, drafts, asked) : []);
	const changes = $derived(base ? [offersChanged(drafts, base) ? 'the offers' : '', filtersChanged(drafts, base) ? 'the filters' : ''].filter(Boolean) : []);

	$effect(() => {
		const read = base;
		if (!read) return;
		untrack(() => {
			const next = reconcile({ drafts, begun, edited, stale, error }, read);
			drafts = next.drafts;
			begun = next.begun;
			edited = next.edited;
			stale = next.stale;
			error = next.error;
		});
	});

	$effect(() => {
		const { to, scrolled } = scrollFor(asked, !!res.data, scrolledFor);
		scrolledFor = scrolled;
		if (!to) return;
		void tick().then(() => document.getElementById('unsold')?.scrollIntoView({ block: 'start' }));
	});

	function change(next: MenuDrafts) {
		drafts = next;
		edited = true;
		error = '';
		dropped = [];
	}

	function editOffer(key: string, patch: Partial<OfferDraft>) {
		change({ ...drafts, offers: drafts.offers.map((o) => (o.key === key ? { ...o, ...patch } : o)) });
	}

	function editFilter(key: string, patch: Partial<FilterDraft>) {
		change({ ...drafts, filters: drafts.filters.map((f) => (f.key === key ? { ...f, ...patch } : f)) });
	}

	function addOffer() {
		made += 1;
		change({ ...drafts, offers: [...drafts.offers, newOffer(`new-offer:${made}`)] });
	}

	function addFilter() {
		made += 1;
		change({ ...drafts, filters: [...drafts.filters, newFilter(`new-filter:${made}`)] });
	}

	function addName(offerKey: string, name: string) {
		const next = withDeviceName(drafts, offerKey, name);
		if (next !== drafts) change(next);
	}

	function addTyped(offerKey: string) {
		addName(offerKey, nameInputs[offerKey] ?? '');
		nameInputs = { ...nameInputs, [offerKey]: '' };
	}

	function discard() {
		if (!base) return;
		drafts = base;
		begun = base;
		edited = false;
		stale = false;
		error = '';
	}

	function errorOf(errors: Errors, field: string): string {
		return errors[field] ?? '';
	}

	async function send() {
		asking = false;
		const data = check?.data;
		if (!data || saving) return;
		saving = true;
		dropped = [];
		try {
			const answer = await fetch(MENU_HREF, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify(data)
			});
			const body = (await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean; dropped?: unknown } | null;
			const outcome = outcomeOfSave(answer.status, body);
			if (outcome.recheckSession) void recheckSession();
			error = outcome.error;
			dropped = outcome.dropped;
			if (!outcome.error) edited = false;
			if (outcome.reread) await res.refresh();
			if (!outcome.error) toast.success('Menu saved');
		} catch {
			error = 'The menu could not be changed. Try again in a moment.';
		} finally {
			saving = false;
		}
	}

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		void res.load(MENU_HREF);
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Menu · {BRAND}</title>
</svelte:head>

{#snippet field(label: string, value: string, oninput: (v: string) => void, problem: string, unit = '', wide = false, mode: 'text' | 'decimal' = 'text')}
	<label class="field" class:wide>
		<span class="field-label">{label}</span>
		<span class="input-wrap">
			<input type="text" inputmode={mode} autocomplete="off" spellcheck="false" {value} aria-invalid={problem ? 'true' : undefined} disabled={saving} oninput={(e) => oninput(e.currentTarget.value)} />
			{#if unit}<span class="unit">{unit}</span>{/if}
		</span>
		{#if problem}<span class="error">{problem}</span>{/if}
	</label>
{/snippet}

{#snippet computeFields(api: string, version: string, onapi: (v: string) => void, onversion: (v: string) => void, errors: Errors)}
	<label class="field">
		<span class="field-label">Compute API</span>
		<span class="input-wrap">
			<select value={api} disabled={saving} onchange={(e) => onapi(e.currentTarget.value)}>
				{#if !COMPUTE_APIS.includes(api as never)}<option value={api}>{api || 'Choose'}</option>{/if}
				{#each COMPUTE_APIS as a (a)}<option value={a}>{API_LABEL[a]}</option>{/each}
			</select>
		</span>
		{#if errorOf(errors, 'computeApi')}<span class="error">{errorOf(errors, 'computeApi')}</span>{/if}
	</label>
	{@render field('Least version', version, onversion, errorOf(errors, 'computeVersion'), '', false, 'decimal')}
{/snippet}

<div class="app">
	<Header title="Menu" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(MENU_HREF)} signInBody="The menu's offers and filters are for the platform's admins." />

		{#if res.data && check}
			<div class="page">
				{#if rows.length > 0}
					<div id="unsold">
						<ContentCard title="Device names no offer names" subtitle="Cards the nodes report under these names sell as nothing until the name is on an offer. Add it to one, then save." info>
							<ul class="unsold">
								{#each rows as row (row.name)}
									{@const chosen = drafts.offers.some((o) => o.key === addTo[row.name]) ? addTo[row.name] : (drafts.offers[0]?.key ?? '')}
									<li class:asked={asked !== '' && row.name === asked}>
										<div class="unsold-name">
											<span class="mono">{row.name}</span>
											<span class="muted">{row.cards === null ? 'from a node page' : `${row.cards} ${row.cards === 1 ? 'card' : 'cards'} on the market`}</span>
										</div>
										<form
											class="unsold-add"
											onsubmit={(e) => {
												e.preventDefault();
												if (chosen) addName(chosen, row.name);
											}}
										>
											<label class="input-wrap">
												<span class="sr-only">Offer for {row.name}</span>
												<select value={chosen} disabled={saving || drafts.offers.length === 0} onchange={(e) => (addTo = { ...addTo, [row.name]: e.currentTarget.value })}>
													{#each drafts.offers as o (o.key)}<option value={o.key}>{o.model || o.id || 'New offer'}</option>{/each}
												</select>
											</label>
											<button class="btn-secondary" type="submit" disabled={saving || !chosen}>Add to offer</button>
										</form>
									</li>
								{/each}
							</ul>
						</ContentCard>
					</div>
				{/if}

				<ContentCard title="Offers" subtitle={`One GPU model each, pooled across every host's cards of it. ${setAtText(res.data.offers_set_at, formatTime)}`} info>
					<div class="blocks">
						{#each drafts.offers as o, i (o.key)}
							{@const errors = check.offers[i]?.errors ?? {}}
							<article class="block panel">
								<header class="block-head">
									<span class="block-title">{o.model.trim() || 'New offer'}</span>
									{#if o.held}<span class="chip neutral">{o.cards} {o.cards === 1 ? 'card' : 'cards'} on the market</span>{/if}
									<button class="btn-secondary remove" type="button" disabled={saving} onclick={() => change({ ...drafts, offers: drafts.offers.filter((x) => x.key !== o.key) })}>Remove offer</button>
								</header>
								<div class="fields">
									{@render field('Id', o.id, (v) => editOffer(o.key, { id: v }), errorOf(errors, 'id'))}
									{@render field('Model', o.model, (v) => editOffer(o.key, { model: v }), errorOf(errors, 'model'))}
									{@render field(`Price per hour`, o.pricePerHour, (v) => editOffer(o.key, { pricePerHour: v }), errorOf(errors, 'pricePerHour'), currency, false, 'decimal')}
									{@render field('Description', o.description, (v) => editOffer(o.key, { description: v }), errorOf(errors, 'description'), '', true)}
									{@render field('Device memory', o.memory, (v) => editOffer(o.key, { memory: v }), errorOf(errors, 'memory'), 'GiB', false, 'decimal')}
									{@render field('Host memory', o.hostMemory, (v) => editOffer(o.key, { hostMemory: v }), errorOf(errors, 'hostMemory'), 'GiB', false, 'decimal')}
									{@render field('Disk', o.disk, (v) => editOffer(o.key, { disk: v }), errorOf(errors, 'disk'), 'GiB', false, 'decimal')}
									{@render computeFields(o.computeApi, o.computeVersion, (v) => editOffer(o.key, { computeApi: v }), (v) => editOffer(o.key, { computeVersion: v }), errors)}
								</div>
								<div class="names">
									<span class="field-label">Device names</span>
									<ul class="name-list">
										{#each o.deviceNames as name, n (`${n}:${name}`)}
											<li class="name-chip">
												<span class="mono">{name}</span>
												<button class="icon-btn" type="button" aria-label={`Remove ${name}`} title="Remove" disabled={saving} onclick={() => change(withoutDeviceName(drafts, o.key, name))}>×</button>
											</li>
										{/each}
									</ul>
									<form
										class="name-add"
										onsubmit={(e) => {
											e.preventDefault();
											addTyped(o.key);
										}}
									>
										<span class="input-wrap">
											<input type="text" autocomplete="off" spellcheck="false" placeholder="A name a node reports, such as NVIDIA GeForce RTX 5090" aria-label={`Add a device name to ${o.model || 'this offer'}`} value={nameInputs[o.key] ?? ''} disabled={saving} oninput={(e) => (nameInputs = { ...nameInputs, [o.key]: e.currentTarget.value })} />
										</span>
										<button class="btn-secondary" type="submit" disabled={saving || !cleanDeviceName(nameInputs[o.key])}>Add name</button>
									</form>
									{#if errorOf(errors, 'deviceNames')}<span class="error">{errorOf(errors, 'deviceNames')}</span>{/if}
								</div>
							</article>
						{/each}
					</div>
					<button class="btn-secondary add" type="button" disabled={saving} onclick={addOffer}>Add an offer</button>
				</ContentCard>

				<ContentCard title="Filters" subtitle={`Floors with no price of their own: each accepts every offer that meets them. ${setAtText(res.data.filters_set_at, formatTime)}`} info>
					<div class="blocks">
						{#each drafts.filters as f, i (f.key)}
							{@const parsed = check.filters[i]}
							{@const errors = parsed?.errors ?? {}}
							{@const taken = acceptedBy(parsed?.value ?? null, drafts)}
							<article class="block panel">
								<header class="block-head">
									<span class="block-title mono">{f.id.trim() || 'New filter'}</span>
									<button class="btn-secondary remove" type="button" disabled={saving} onclick={() => change({ ...drafts, filters: drafts.filters.filter((x) => x.key !== f.key) })}>Remove filter</button>
								</header>
								<div class="fields">
									{@render field('Id', f.id, (v) => editFilter(f.key, { id: v }), errorOf(errors, 'id'))}
									{@render field('Description', f.description, (v) => editFilter(f.key, { description: v }), errorOf(errors, 'description'), '', true)}
									{@render field('Device memory', f.memory, (v) => editFilter(f.key, { memory: v }), errorOf(errors, 'memory'), 'GiB', false, 'decimal')}
									{@render field('Host memory', f.hostMemory, (v) => editFilter(f.key, { hostMemory: v }), errorOf(errors, 'hostMemory'), 'GiB', false, 'decimal')}
									{@render field('Disk', f.disk, (v) => editFilter(f.key, { disk: v }), errorOf(errors, 'disk'), 'GiB', false, 'decimal')}
									{@render computeFields(f.computeApi, f.computeVersion, (v) => editFilter(f.key, { computeApi: v }), (v) => editFilter(f.key, { computeVersion: v }), errors)}
								</div>
								{#if taken === null}
									<p class="accepts muted">Complete its floors to see the offers it accepts.</p>
								{:else if taken.length === 0}
									<p class="accepts error" role="alert">It accepts no offer: the API refuses a filter that accepts none.</p>
								{:else}
									{@const range = hourRange(taken)}
									<p class="accepts">
										Accepts <span class="mono">{taken.map((o) => o.Id).join(', ')}</span>, cheapest first{#if range}, at {showRange(range, currency)}{/if}.
									</p>
								{/if}
							</article>
						{/each}
					</div>
					<button class="btn-secondary add" type="button" disabled={saving} onclick={addFilter}>Add a filter</button>
				</ContentCard>

				<div class="savebar panel" aria-live="polite">
					<div class="save-state">
						{#if saving}
							<span><span class="spinner-inline"></span> Saving…</span>
						{:else if changes.length === 0}
							<span class="muted">No change to save.</span>
						{:else}
							<span>Unsaved changes to {changes.join(' and ')}.</span>
						{/if}
						{#if stale}<span class="warning-text">The menu was changed elsewhere since these edits began: saving sends these lists whole, over it.</span>{/if}
						{#each check.problems as problem (problem)}<span class="error">The API would refuse it: {problem}.</span>{/each}
						{#if changes.length > 0 && !check.complete}<span class="error">Complete the fields marked above.</span>{/if}
						{#if error}<span class="error" role="alert">{error}</span>{/if}
						{#if dropped.length > 0}<span class="warning-text" role="status">{droppedText(dropped)}</span>{/if}
					</div>
					<div class="save-actions">
						<button class="btn-secondary" type="button" disabled={saving || !edited} onclick={discard}>Discard</button>
						<button class="btn-primary" type="button" disabled={saving || !check.data} onclick={() => (asking = true)}>{saving ? 'Saving…' : 'Save'}</button>
					</div>
				</div>
			</div>
		{/if}
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<ConfirmModal show={asking} title={`Save ${changes.join(' and ')}?`} confirmLabel="Save" cancelLabel="Cancel" onconfirm={send} oncancel={() => (asking = false)}>
	{OFFERS_WARNING}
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

	.blocks {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.block {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}

	.block-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.block-title {
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.remove {
		margin-left: auto;
		padding: 6px 12px;
		font-size: 0.8rem;
	}

	.add {
		margin-top: 12px;
	}

	.fields {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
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
		min-width: 0;
	}

	.input-wrap:focus-within {
		border-color: var(--color-accent);
	}

	input,
	select {
		flex: 1;
		min-width: 0;
		padding: 10px 12px;
		border: 0;
		background: transparent;
		color: var(--color-text-hi);
		font: inherit;
		outline: none;
	}

	select option {
		background: var(--color-bg-secondary);
		color: var(--color-text-primary);
	}

	.unit {
		padding: 0 12px;
		color: var(--color-text-med);
		font-size: 0.9rem;
		white-space: nowrap;
	}

	.error {
		font-size: 0.8rem;
		color: var(--color-danger);
		overflow-wrap: anywhere;
	}

	.warning-text {
		font-size: 0.8rem;
		color: var(--color-warning);
	}

	.names {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.name-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}

	.name-chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		max-width: 100%;
		padding: 2px 4px 2px 10px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-chip);
		background: var(--color-surface-subtle);
		font-size: 0.8rem;
	}

	.name-chip .mono {
		overflow-wrap: anywhere;
	}

	.name-add,
	.unsold-add {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.name-add .input-wrap,
	.unsold-add .input-wrap {
		flex: 1 1 200px;
	}

	.accepts {
		margin: 0;
		font-size: 0.85rem;
		overflow-wrap: anywhere;
	}

	.unsold {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.unsold li {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 10px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
	}

	.unsold li.asked {
		border-color: var(--color-accent);
		background: var(--color-row-active-bg);
	}

	.unsold-name {
		display: flex;
		flex-direction: column;
		gap: 2px;
		overflow-wrap: anywhere;
	}

	.unsold-name .muted {
		font-size: 0.8rem;
	}

	.savebar {
		position: sticky;
		bottom: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
		z-index: 1;
	}

	.save-state {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 0.9rem;
	}

	.save-actions {
		display: flex;
		gap: 8px;
		justify-content: flex-end;
	}

	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}

	@media (min-width: 641px) {
		.fields {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}

		.field.wide {
			grid-column: 1 / -1;
		}

		.unsold li {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
		}

		.unsold-add {
			flex: 0 1 420px;
			flex-wrap: nowrap;
		}

		.savebar {
			flex-direction: row;
			align-items: center;
			justify-content: space-between;
		}
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
