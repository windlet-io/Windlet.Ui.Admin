<script lang="ts">
	import { onMount } from 'svelte';
	import { toast } from 'svelte-5-french-toast';
	import type { Profile } from '#lib/apiTypes.js';
	import { ACTIVATE_HREF, agentName } from '#lib/activation.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import { BRAND } from '#lib/config.js';
	import { fetchOwn, OwnFetchError } from '#lib/fetchOwn.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { PROFILE_HREF } from '#lib/navItems.js';
	import { NOT_SHOWING_AFTER_MS, outcomeOfFailure, outcomeOfRevoke } from '#lib/revokeOutcome.js';
	import { ensureUserLoaded, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<Profile>();

	let confirming = $state(false);
	let revoking = $state(false);
	let notShowing = $state(false);
	let error = $state('');
	let waiting = $state(false);
	let notShowingYet: ReturnType<typeof setTimeout> | null = null;

	res.rereadOnFacts((fact) => fact.type === 'AdminKeyRevoked');

	$effect(() => {
		if (waiting && res.data?.key === null) {
			stopWaiting();
			revoking = false;
			notShowing = false;
			error = '';
			toast.success('Key revoked');
		}
	});

	function stopWaiting() {
		if (notShowingYet) clearTimeout(notShowingYet);
		notShowingYet = null;
		waiting = false;
	}

	function waitForFact() {
		stopWaiting();
		notShowing = false;
		waiting = true;
		notShowingYet = setTimeout(() => {
			stopWaiting();
			revoking = false;
			error = '';
			notShowing = true;
		}, NOT_SHOWING_AFTER_MS);
	}

	async function settle(send: boolean) {
		if (revoking) return;
		confirming = false;
		revoking = true;
		error = '';
		let sent = !send;
		try {
			if (send) {
				const answer = await fetch(PROFILE_HREF, { method: 'POST', credentials: 'include', headers: { Accept: 'application/json' } });
				const body = answer.ok ? null : ((await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null);
				const outcome = outcomeOfRevoke(answer.status, body);
				if (outcome.recheckSession) void recheckSession();
				error = outcome.error;
				if (!outcome.waitForFact) return;
				waitForFact();
				return;
			}
			notShowing = false;
			res.data = await fetchOwn<Profile>(PROFILE_HREF);
			if (res.data.key === null) toast.success('Key revoked');
			else notShowing = true;
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			const failure = outcomeOfFailure(sent, err instanceof OwnFetchError ? err.message : null);
			notShowing = failure.notShowing;
			error = failure.error;
		} finally {
			if (!waiting) revoking = false;
		}
	}

	onMount(() => {
		void ensureUserLoaded();
		void res.load(PROFILE_HREF);
		return () => {
			stopWaiting();
			res.dispose();
		};
	});
</script>

<svelte:head>
	<title>Profile · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header title="Profile" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(PROFILE_HREF)} signInBody="The profile is for the platform's admins." />

		{#if session.user?.authenticated}
			<div class="page">
				<ContentCard title="You">
					<dl class="facts">
						<div><dt>Email</dt><dd>{session.user.email || '—'}</dd></div>
						<div><dt>Hanko subject</dt><dd class="mono">{session.user.subject}</dd></div>
					</dl>
				</ContentCard>

				{#if res.data}
					<ContentCard title="Agent key" subtitle="The key an agent uses to act as you on the admin lane. The key itself is never shown.">
						{#if res.data.key}
							<div class="credential">
								<span class="credential-icon" aria-hidden="true">
									<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
										<circle cx="8" cy="15" r="4" /><path d="M10.8 12.2 20 3M16 7l3 3M14 9l2 2" />
									</svg>
								</span>
								<div class="credential-text">
									<p class="credential-title"><span class="label">{agentName(res.data.key.label)}</span></p>
									<p class="credential-meta">Created {formatTime(res.data.key.created_at)}</p>
								</div>
								<div class="actions">
									{#if notShowing}
										<button class="btn-secondary" type="button" disabled={revoking} onclick={() => settle(false)}>{revoking ? 'Checking…' : 'Check again'}</button>
										<button class="btn-secondary revoke" type="button" disabled={revoking} onclick={() => (confirming = true)}>Revoke again</button>
									{:else}
										<button class="btn-secondary revoke" type="button" disabled={revoking} onclick={() => (confirming = true)}>{revoking ? 'Revoking…' : 'Revoke'}</button>
									{/if}
								</div>
							</div>
							{#if notShowing}<p class="pending" role="status">The revoke is not showing yet. Check again, or revoke again if it was not taken.</p>{/if}
							{#if error}<p class="error" role="alert">{error}</p>{/if}
						{:else}
							{#if error}<p class="error" role="alert">{error}</p>{/if}
							<EmptyState title="No agent holds your key" description="An agent is signed in by approving the code it shows on /activate.">
								<a class="btn-secondary" href={ACTIVATE_HREF}>Open /activate</a>
							</EmptyState>
						{/if}
					</ContentCard>
				{/if}
			</div>
		{/if}
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<ConfirmModal show={confirming} title="Revoke your admin key?" variant="danger" confirmLabel="Revoke key" cancelLabel="Cancel" onconfirm={() => settle(true)} oncancel={() => (confirming = false)}>
	The agent holding your admin key stops working at once and cannot be recovered; only you, in person, can approve a new one.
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

	.credential {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		padding: 12px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface-tint);
	}

	.credential-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		border-radius: var(--radius-btn);
		background: var(--color-row-active-bg);
		color: var(--color-accent);
	}

	.credential-icon svg {
		width: 20px;
		height: 20px;
	}

	.credential-text {
		flex: 1 1 160px;
		min-width: 0;
	}

	.credential-title {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		overflow-wrap: anywhere;
	}

	.credential-meta {
		margin: 2px 0 0;
		font-size: 0.8rem;
		color: var(--color-text-med);
	}

	.facts {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 12px;
	}

	.facts div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	dt {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.label {
		font-weight: 600;
		color: var(--color-text-hi);
		unicode-bidi: isolate;
	}

	.mono {
		font-family: var(--font-mono);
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

	.revoke {
		color: var(--color-danger);
		border-color: var(--color-danger);
	}

	.error,
	.pending {
		margin: 10px 0 0;
		font-size: 0.85rem;
	}

	.error {
		color: var(--color-danger);
	}

	.pending {
		color: var(--color-text-med);
	}

	@media (min-width: 641px) {
		.actions {
			flex: 0 0 auto;
		}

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
