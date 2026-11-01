<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { toast } from 'svelte-5-french-toast';
	import type { PriceAmount, Prices } from '#lib/apiTypes.js';
	import AmountRow from '#lib/components/AmountRow.svelte';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import { BRAND } from '#lib/config.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { PRICES_HREF } from '#lib/navItems.js';
	import { type AwaitedAmount, bySize, consequence, multiplierFor, multiplierOf, NO_OVERRIDE, pricePerHour, settleAmounts, showAmount, showPrice } from '#lib/pricesView.js';
	import { outcomeOfSet } from '#lib/settingsView.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<Prices>();
	res.rereadOnFacts((fact) => fact.type === 'PlatformSettingSet' || fact.type === 'AccountPriceSet');
	onSessionReturn(connectLive);

	const NOT_YET = 'Held, and not applied yet: consumer orders and prices per account wait for placement by tier (spec#201).';

	let accountInput = $state('');
	let saving = $state('');
	let errors = $state<Record<string, string>>({});
	let awaited = $state<Record<string, AwaitedAmount>>({});
	let asking = $state<{ amount: PriceAmount; value: number | typeof NO_OVERRIDE; account: string | null } | null>(null);

	const currency = $derived(res.data?.currency ?? '');
	const fleetMultiplier = $derived(multiplierOf(res.data?.amounts ?? []));
	const accountAmounts = $derived(res.data?.account?.amounts ?? []);
	const accountMultiplier = $derived(multiplierOf(accountAmounts));

	const held = $derived(
		Object.fromEntries([...(res.data?.amounts ?? []).map((a) => [key(a.name, null), a] as const), ...accountAmounts.map((a) => [key(a.name, res.data?.account?.id ?? null), a] as const)])
	);

	$effect(() => {
		const next = settleAmounts(untrack(() => errors), awaited, held);
		if (next.awaited !== untrack(() => awaited)) {
			errors = next.errors;
			awaited = next.awaited;
		}
	});

	function key(name: string, account: string | null): string {
		return account ? `${account}/${name}` : name;
	}

	function clearError(name: string, account: string | null) {
		const { [key(name, account)]: _gone, ...rest } = errors;
		errors = rest;
	}

	function showAccount() {
		const id = accountInput.trim();
		void res.load(id ? `${PRICES_HREF}?account=${encodeURIComponent(id)}` : PRICES_HREF);
	}

	async function send() {
		const wanted = asking;
		asking = null;
		if (!wanted || saving) return;
		const { amount, value, account } = wanted;
		const at = key(amount.name, account);
		saving = at;
		try {
			const answer = await fetch(PRICES_HREF, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({ name: amount.name, value: String(value), account: account ?? undefined })
			});
			const body = answer.ok ? null : ((await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null);
			const outcome = outcomeOfSet(answer.status, body);
			if (outcome.recheckSession) void recheckSession();
			errors = { ...errors, [at]: outcome.error };
			const { [at]: _settled, ...others } = awaited;
			awaited = outcome.error && outcome.reread ? { ...others, [at]: { value: amount.value, setAt: amount.set_at } } : others;
			if (outcome.reread) await res.refresh();
			if (!outcome.error) toast.success(amount.label);
		} catch {
			errors = { ...errors, [at]: 'The price could not be changed. Try again in a moment.' };
		} finally {
			saving = '';
		}
	}

	function askText(ask: NonNullable<typeof asking>): string {
		const to = ask.value === NO_OVERRIDE ? 'the global amount' : showAmount(ask.amount, ask.value, currency);
		return `${ask.amount.label}: set to ${to}?`;
	}

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		void res.load(PRICES_HREF);
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Prices · {BRAND}</title>
</svelte:head>

{#snippet grid(amounts: PriceAmount[], multiplier: number, account: string | null)}
	{#each bySize(amounts) as size (size.size)}
		<ContentCard title={size.size}>
			<div class="tiers">
				{#each size.tiers as row (row.tier)}
					{@const at = multiplierFor(row.tier, multiplier, account)}
					<div class="tier">
						<h3>{row.tier}</h3>
						{#if row.tier === 'consumer' || account}<p class="meta">{NOT_YET}</p>{/if}
						<AmountRow busy={saving !== ''} amount={row.base} label="Base" {currency} saving={saving === key(row.base.name, account)} error={errors[key(row.base.name, account)] ?? ''} onask={(amount, value) => (asking = { amount, value, account })} onedit={(name) => clearError(name, account)} />
						<AmountRow busy={saving !== ''} amount={row.ret} label="Return" {currency} saving={saving === key(row.ret.name, account)} error={errors[key(row.ret.name, account)] ?? ''} onask={(amount, value) => (asking = { amount, value, account })} onedit={(name) => clearError(name, account)} />
						<p class="price">Price at {(at / 100).toFixed(2)}: {showPrice(pricePerHour(row, at), currency)}</p>
					</div>
				{/each}
			</div>
		</ContentCard>
	{/each}
{/snippet}

<div class="app">
	<Header title="Prices" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(PRICES_HREF)} signInBody="The prices are for an administrator: sign in." />

		{#if res.data}
			<div class="page">
				<p class="intro">
					A price is its base plus its return times the multiplier. The base is the rent, or the platform's fee on a consumer machine, and is paid at every multiplier: 0 charges nothing on top and is never a free job. A change holds for orders placed from then on; an order placed already keeps its receipt.
				</p>

				{#if fleetMultiplier}
					<ContentCard title={fleetMultiplier.label} subtitle="1.00 is the default return, 0 none, 1.20 a return 20% larger.">
						<AmountRow busy={saving !== ''} amount={fleetMultiplier} label="Multiplier" {currency} saving={saving === fleetMultiplier.name} error={errors[fleetMultiplier.name] ?? ''} onask={(amount, value) => (asking = { amount, value, account: null })} onedit={(name) => clearError(name, null)} />
					</ContentCard>
				{/if}

				{@render grid(res.data.amounts, fleetMultiplier?.value ?? 100, null)}

				<ContentCard title="An exception for one account" subtitle="Override a global amount for the account that hosts a node. The fleet takes none: its amounts are the ones above.">
					<form
						class="find"
						onsubmit={(e) => {
							e.preventDefault();
							showAccount();
						}}
					>
						<label class="find-field">
							<span class="field-label">Account</span>
							<input type="text" list="hosting-accounts" autocomplete="off" bind:value={accountInput} />
						</label>
						<datalist id="hosting-accounts">
							{#each res.data.accounts as id (id)}<option value={id}></option>{/each}
						</datalist>
						<button class="btn-secondary" type="submit">Show</button>
					</form>
					{#if res.data.refused}<p class="refused" role="alert">{res.data.refused}</p>{/if}
				</ContentCard>

				{#if res.data.account}
					{@const id = res.data.account.id}
					{#key id}
						<h2 class="account mono">{id}</h2>
						{#if accountMultiplier}
							<ContentCard title={accountMultiplier.label} subtitle={NOT_YET}>
								<AmountRow busy={saving !== ''} amount={accountMultiplier} label="Multiplier" {currency} saving={saving === key(accountMultiplier.name, id)} error={errors[key(accountMultiplier.name, id)] ?? ''} onask={(amount, value) => (asking = { amount, value, account: id })} onedit={(name) => clearError(name, id)} />
							</ContentCard>
						{/if}
						{@render grid(accountAmounts, accountMultiplier?.value ?? 100, id)}
					{/key}
				{/if}
			</div>
		{/if}
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<ConfirmModal show={asking !== null} title={asking ? askText(asking) : ''} confirmLabel="Set it" cancelLabel="Cancel" onconfirm={send} oncancel={() => (asking = null)}>
	{asking ? consequence(asking.amount.name, asking.account) : ''}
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

	.tiers {
		display: grid;
		gap: 20px;
	}

	.tier {
		display: grid;
		gap: 12px;
	}

	h3 {
		margin: 0;
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--color-text-hi);
		text-transform: capitalize;
	}

	.price {
		margin: 0;
		font-weight: 600;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.meta {
		margin: 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
	}

	.refused {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	.account {
		margin: 8px 0 0;
		font-size: 0.95rem;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.mono {
		font-family: var(--font-mono);
	}

	.find {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 8px;
	}

	.find-field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 240px;
		min-width: 0;
	}

	.field-label {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.find-field input {
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-btn);
		background: var(--color-surface-tint);
		color: var(--color-text-hi);
		font: inherit;
		outline: none;
	}

	.find-field input:focus {
		border-color: var(--color-accent);
	}
</style>
