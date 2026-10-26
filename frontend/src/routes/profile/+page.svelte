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
	import { followUntilGone, pause } from '#lib/revokeFollow.js';
	import { ensureUserLoaded, recheckSession, session } from '#lib/state/session.svelte.js';

	const res = new OwnResource<Profile>();

	let confirming = $state(false);
	let revoking = $state(false);
	let notShowing = $state(false);
	let error = $state('');
	let following: AbortController | null = null;

	async function follow(quietly = false) {
		following?.abort();
		const controller = new AbortController();
		following = controller;
		notShowing = false;
		const end = await followUntilGone({ read: () => fetchOwn<Profile>(PROFILE_HREF), sleep: pause, now: Date.now, signal: controller.signal });
		if (end === 'gone') {
			error = '';
			res.data = { key: null };
			toast.success('Key revoked');
		} else if (end === 'not-showing' && !quietly) {
			error = '';
			notShowing = true;
		}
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
				if (!answer.ok) {
					if (answer.status === 401) void recheckSession();
					const body = (await answer.json().catch(() => null)) as { error?: string; unconfirmed?: boolean } | null;
					error = body?.error ?? `The revoke was not taken (HTTP ${answer.status}).`;
					if (answer.status === 503) void follow(true).catch(() => undefined);
					if (body?.unconfirmed !== true) return;
				}
				sent = true;
			}
			await follow();
		} catch (err) {
			if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
			if (sent) notShowing = true;
			error = err instanceof OwnFetchError ? err.message : sent ? 'The key could not be read. Check your connection and try again.' : 'The revoke could not be sent. Check your connection and try again.';
		} finally {
			revoking = false;
		}
	}

	onMount(() => {
		void ensureUserLoaded();
		void res.load(PROFILE_HREF);
		return () => {
			following?.abort();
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
					<ContentCard title="Agent key" subtitle="The key your agent acts as you with; never the key itself">
						{#if res.data.key}
							<div class="key">
								<dl class="facts">
									<div><dt>Label</dt><dd class="label">{agentName(res.data.key.label)}</dd></div>
									<div><dt>Created</dt><dd>{formatTime(res.data.key.created_at)}</dd></div>
								</dl>
								{#if error}<p class="error" role="alert">{error}</p>{/if}
								{#if notShowing}
									<p class="pending" role="status">The revoke is not showing yet. Check again, or revoke again if it was not taken.</p>
									<div class="actions">
										<button class="btn-secondary" type="button" disabled={revoking} onclick={() => settle(false)}>{revoking ? 'Checking…' : 'Check again'}</button>
										<button class="btn-secondary revoke" type="button" disabled={revoking} onclick={() => (confirming = true)}>Revoke again</button>
									</div>
								{:else}
									<div class="actions">
										<button class="btn-secondary revoke" type="button" disabled={revoking} onclick={() => (confirming = true)}>{revoking ? 'Revoking…' : 'Revoke'}</button>
									</div>
								{/if}
							</div>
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

	.key {
		display: flex;
		flex-direction: column;
		gap: 12px;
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
	}

	.actions button {
		flex: 1 1 140px;
	}

	.revoke {
		color: var(--color-danger);
		border-color: var(--color-danger);
	}

	.error,
	.pending {
		margin: 0;
		font-size: 0.85rem;
	}

	.error {
		color: var(--color-danger);
	}

	.pending {
		color: var(--color-text-med);
	}

	@media (min-width: 641px) {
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
