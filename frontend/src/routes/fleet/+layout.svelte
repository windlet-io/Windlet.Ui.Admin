<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { page } from '$app/state';
	import ContextNav from '#lib/components/ContextNav.svelte';
	import Header from '#lib/components/Header.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { BRAND } from '#lib/config.js';
	import { handlePromiseError } from '#lib/handlePromiseError.js';
	import { breadcrumbOf, isHomePage } from '#lib/navItems.js';
	import { nameOf } from '#lib/fleetView.js';
	import { startClock } from '#lib/state/clock.svelte.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { nodeNames } from '#lib/state/names.svelte.js';
	import { fetchCurrentUser, onSessionReturn, session, setUser } from '#lib/state/session.svelte.js';

	let { children }: { children: Snippet } = $props();

	onSessionReturn(connectLive);

	let error = $state('');
	let retrying = $state(false);

	const path = $derived(page.url.pathname);
	const home = $derived(isHomePage(path));
	const crumbs = $derived(breadcrumbOf(path, (id) => nameOf(nodeNames.byId, id)));
	const title = $derived(crumbs[crumbs.length - 1]?.label ?? BRAND);

	async function resolveSession() {
		error = '';
		try {
			const user = await fetchCurrentUser();
			setUser(user);
			if (user.authenticated) connectLive();
		} catch (e) {
			handlePromiseError(e, 'Loading the session:');
			error = 'Something went wrong while loading your session. Please try again.';
		}
	}

	async function retry() {
		retrying = true;
		await resolveSession();
		retrying = false;
	}

	onMount(() => {
		startClock();
		void resolveSession();
	});
</script>

<svelte:head>
	<title>{title} · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header {title} subtitle={home ? BRAND : ''} breadcrumb={home ? [] : crumbs} />
	<ContextNav />
	<main class="content">
		{#if error}
			<div class="gate">
				<h2>Something went wrong</h2>
				<p>{error}</p>
				<div class="gate-actions">
					<button type="button" class="btn-primary" onclick={retry} disabled={retrying}>{retrying ? 'Retrying…' : 'Try again'}</button>
					<a class="btn-secondary" href="/">Back to home</a>
				</div>
			</div>
		{:else if session.user?.authenticated}
			{@render children()}
		{:else if session.user}
			<SignInRequired title="Sign in to {BRAND}" body="The fleet is for the platform's admins." />
		{:else}
			<div class="loading"><span class="spinner-inline"></span><span>Loading…</span></div>
		{/if}
	</main>
	{#if session.user?.authenticated && !error}
		<MobileBottomNav />
	{/if}
</div>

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

	.loading {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 64px 0;
		color: var(--color-text-muted);
	}

	.gate {
		max-width: 480px;
		margin: 48px auto;
		padding: 24px 20px;
		text-align: center;
		background: var(--color-card-bg);
		border: 1px solid var(--color-card-border);
		border-radius: var(--radius-card);
		box-sizing: border-box;
		width: 100%;
	}

	.gate h2 {
		margin: 0 0 8px;
		font-size: 1.1rem;
	}

	.gate p {
		margin: 0 0 20px;
		color: var(--color-text-med);
	}

	.gate-actions {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	@media (min-width: 481px) {
		.gate-actions {
			flex-direction: row;
			justify-content: center;
		}
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
