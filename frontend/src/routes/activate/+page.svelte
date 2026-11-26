<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { AdminRegistration } from '#lib/apiTypes.js';
	import { ACTIVATE_HREF, activationHref, agentName, formatUserCode, normaliseUserCode, onTold, takenWhenGone, type Told } from '#lib/activation.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import Header from '#lib/components/Header.svelte';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { BRAND } from '#lib/config.js';
	import { fetchOwn, OwnFetchError } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { FLEET_HREF } from '#lib/navItems.js';
	import { connectLive, live } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, whenSessionResolved } from '#lib/state/session.svelte.js';

	type Action = 'approve' | 'deny';

	let anonymous = $state(false);
	let ready = $state(false);
	let codeInput = $state('');
	let looking = $state(false);
	let lookupError = $state('');
	let registration = $state<AdminRegistration | null>(null);
	let reason = $state('');
	let confirming = $state(false);
	let sending = $state(false);
	let decided = $state<Action | null>(null);
	let decisionError = $state('');
	let unconfirmed = $state(false);
	let attempted = $state<Action | null>(null);
	let decidedAgent = $state('');
	let claimed = $state(false);

	let held: Told[] = [];

	onSessionReturn(connectLive);

	let seen = untrack(() => live.fleet.seq);
	$effect(() => {
		const fleet = live.fleet;
		untrack(() => {
			const fresh = fleet.facts.filter((f) => f.seq > seen);
			seen = fleet.seq;
			for (const fact of fresh) if (fact.type === 'AdminRegistrationChanged') heard(fact);
		});
	});

	let opened = untrack(() => live.opened);
	$effect(() => {
		const now = live.opened;
		if (now === opened) return;
		opened = now;
		untrack(() => {
			if (registration && !decided) void lookAgain(null);
		});
	});

	function heard(told: Told) {
		const now = onTold({ decided, decidedAgent, shownAgent: registration?.agentLabel ?? null, sending }, told);
		if (now === 'claimed') claimed = true;
		else if (now === 'hold') held.push(told);
		else if (now === 'look') void lookAgain(told);
	}

	async function lookAgain(told: Told | null) {
		const shown = registration;
		if (!shown) return;
		try {
			const still = await fetchOwn<AdminRegistration>(activationHref(normaliseUserCode(shown.userCode)));
			if (registration !== shown) return;
			if (decided || sending) {
				if (told) heard(told);
				return;
			}
			registration = still;
		} catch (err) {
			if (registration !== shown || !(err instanceof OwnFetchError) || err.status !== 404) return;
			if (decided || sending) {
				if (told) heard(told);
				return;
			}
			const taken = takenWhenGone(unconfirmed, attempted, told);
			unconfirmed = false;
			decisionError = '';
			if (taken) {
				decidedAgent = shown.agentLabel;
				claimed = taken.claimed;
				decided = taken.decided;
				return;
			}
			registration = null;
			lookupError = 'This code is no longer waiting: it was approved, denied or collected meanwhile.';
		}
	}

	async function lookup() {
		lookupError = '';
		decisionError = '';
		registration = null;
		unconfirmed = false;
		const code = normaliseUserCode(codeInput);
		if (!code) {
			lookupError = 'A code is eight letters and digits, like XXXX-XXXX, as your agent showed it.';
			return;
		}
		codeInput = formatUserCode(code);
		void goto(activationHref(code), { shallow: true, replace: true });
		looking = true;
		const openedBefore = live.opened;
		try {
			registration = await fetchOwn<AdminRegistration>(activationHref(code));
			if (live.opened !== openedBefore) void lookAgain(null);
		} catch (err) {
			lookupError = err instanceof Error ? err.message : 'The code could not be looked up. Try again.';
		} finally {
			looking = false;
		}
	}

	async function decide(action: Action) {
		if (!registration || sending) return;
		const asking = registration;
		confirming = false;
		sending = true;
		decisionError = '';
		attempted = action;
		try {
			const res = await fetch(ACTIVATE_HREF, {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
				body: JSON.stringify({ action, registrationId: registration.registrationId, userCode: registration.userCode, reason: action === 'deny' ? reason : undefined })
			});
			if (res.ok) {
				decidedAgent = asking.agentLabel;
				decided = action;
				return;
			}
			const body = (await res.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null;
			unconfirmed = body?.unconfirmed === true;
			decisionError = body?.error ?? `The decision was not taken (HTTP ${res.status}).`;
		} catch {
			decisionError = 'The decision could not be sent. Check your connection and try again.';
		} finally {
			sending = false;
			for (const told of held.splice(0)) heard(told);
		}
	}

	onMount(async () => {
		codeInput = formatUserCode(normaliseUserCode(page.url.searchParams.get('code')));
		void ensureUserLoaded();
		anonymous = (await whenSessionResolved()) === 'anonymous';
		ready = true;
		if (!anonymous) connectLive();
		if (!anonymous && codeInput) await lookup();
	});
</script>

<svelte:head>
	<title>Approve an agent · {BRAND}</title>
</svelte:head>

<div class="public">
	<Header title="Approve an agent" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		{#if anonymous}
			<SignInRequired title="Approving an agent needs your admin sign-in" body="Sign in to see which agent is asking and decide." returnTo={activationHref(normaliseUserCode(codeInput))} />
		{:else if ready}
			<div class="activate">
				{#if decided === 'approve'}
					<ContentCard title="Approved" badge="Admin agent">
						<div class="done" aria-live="polite">
							{#if claimed}
								<p role="status">The agent has collected your admin key: it acts as you on the admin lane now, and the admin key your last agent held no longer works.</p>
							{:else}
								<p>The agent receives your admin key the next time it polls; until then nothing has changed.</p>
								<p>Once it has collected the key, the admin key your last agent held stops working.</p>
							{/if}
							<a class="btn-secondary" href={FLEET_HREF}>Go to the fleet</a>
						</div>
					</ContentCard>
				{:else if decided === 'deny'}
					<ContentCard title="Denied" badge="Admin agent">
						<div class="done" aria-live="polite">
							<p>The agent is told access was denied on its next poll. Nothing else changed.</p>
							<a class="btn-secondary" href={FLEET_HREF}>Go to the fleet</a>
						</div>
					</ContentCard>
				{:else}
					<ContentCard title="An agent is asking to act as you on the admin lane" subtitle="Enter the code it showed you, then approve or deny." info>
						<form
							class="lookup"
							onsubmit={(e) => {
								e.preventDefault();
								void lookup();
							}}
						>
							<label for="code">The code your agent showed you</label>
							<div class="row">
								<input
									id="code"
									name="code"
									autocomplete="off"
									autocapitalize="characters"
									spellcheck="false"
									placeholder="XXXX-XXXX"
									maxlength="12"
									bind:value={codeInput}
								/>
								<button class="btn-secondary" type="submit" disabled={looking}>{looking ? 'Looking…' : 'Look up'}</button>
							</div>
							{#if lookupError}<p class="error" role="alert">{lookupError}</p>{/if}
						</form>
					</ContentCard>

					{#if registration}
						<ContentCard title="Who is asking" badge="Admin agent">
							<div class="decision">
								<dl class="facts">
									<dt>Agent</dt>
									<dd class="label">{agentName(registration.agentLabel)}</dd>
									<dt>Code</dt>
									<dd class="mono">{registration.userCode}</dd>
									<dt>Expires</dt>
									<dd>{formatTime(registration.expiresAt)}</dd>
									<dt>Key</dt>
									<dd>{registration.keyModel}</dd>
								</dl>

								<p class="warning">Approving gives this agent an administrator's key: it reads the whole fleet and onboards, opens, closes and retires nodes as you, until you revoke it or approve another agent.</p>
								<label class="reason-label" for="reason">Reason for denying (optional, recorded, never shown to the agent)</label>
								<textarea id="reason" rows="2" maxlength="500" bind:value={reason}></textarea>
								{#if decisionError}<p class="error" role="alert">{decisionError}</p>{/if}
								{#if !unconfirmed}
									<div class="actions">
										<button class="btn-primary" type="button" disabled={sending} onclick={() => (confirming = true)}>{sending ? 'Sending…' : 'Approve'}</button>
										<button class="btn-secondary" type="button" disabled={sending} onclick={() => decide('deny')}>Deny</button>
									</div>
								{/if}
							</div>
						</ContentCard>
					{/if}
				{/if}
			</div>
		{/if}
	</main>
</div>

<ConfirmModal show={confirming} title="Approve this agent?" confirmLabel="Approve" onconfirm={() => decide('approve')} oncancel={() => (confirming = false)}>
	<strong class="agent">{agentName(registration?.agentLabel ?? '')}</strong> receives an administrator's key on its next poll and acts as you on the admin lane. Once it
	has collected it, the admin key your last agent held stops working.
</ConfirmModal>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}

	.content {
		padding: 12px;
	}

	.activate {
		max-width: 720px;
		width: 100%;
		margin: 0 auto;
		display: grid;
		gap: 12px;
	}

	.lookup label,
	.reason-label {
		display: block;
		font-size: 0.82rem;
		color: var(--color-text-med);
		margin-bottom: 6px;
	}

	.row {
		display: flex;
		gap: 8px;
	}

	.row input {
		flex: 1;
		min-width: 0;
		box-sizing: border-box;
		font-family: var(--font-mono);
		font-size: 16px;
		letter-spacing: 0.1em;
		text-transform: uppercase;
		padding: 9px 12px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
	}

	.decision,
	.done {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.done p,
	.warning {
		margin: 0;
		font-size: 0.9rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	.done a {
		align-self: flex-start;
	}

	.facts {
		display: grid;
		grid-template-columns: max-content minmax(0, 1fr);
		gap: 6px 16px;
		margin: 0;
		font-size: 0.85rem;
	}

	.facts dt {
		color: var(--color-text-lo);
	}

	.facts dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.facts .label {
		font-weight: 600;
		color: var(--color-text-hi);
		unicode-bidi: isolate;
	}

	.mono {
		font-family: var(--font-mono);
	}

	.agent {
		display: block;
		margin: 6px 0;
		color: var(--color-text-hi);
		unicode-bidi: isolate;
	}

	textarea {
		width: 100%;
		box-sizing: border-box;
		padding: 8px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		font: inherit;
		font-size: 16px;
		resize: vertical;
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.actions button {
		flex: 1 1 140px;
	}

	.error {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 641px) {
		.actions button {
			flex: 0 0 auto;
		}

		textarea {
			font-size: 0.9rem;
		}
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
		}
	}
</style>
