<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { authDrawer, openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { recheckSession, session, startSessionProbe } from '#lib/state/session.svelte.js';

	onMount(() => startSessionProbe());

	$effect(() => {
		if (!authDrawer.open) void recheckSession();
	});
</script>

{#if session.expired}
	<div class="banner" role="status" aria-live="polite">
		<span>Your session has expired: sign in again to see the fleet.</span>
		<button type="button" class="signin" onclick={() => openAuthDrawer(`${page.url.pathname}${page.url.search}`)}>Sign in</button>
	</div>
{/if}

<style>
	.banner {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 9990;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 4px 8px;
		background: var(--color-accent-hover);
		color: #ffffff;
		font-size: 0.72rem;
		font-weight: 600;
		text-align: center;
		box-sizing: border-box;
	}

	.signin {
		flex: 0 0 auto;
		background: #ffffff;
		color: #0b0f14;
		border-radius: 4px;
		padding: 2px 10px;
		font-size: 0.78rem;
		font-weight: 700;
	}

	@media (min-width: 601px) {
		.banner {
			font-size: 0.8rem;
		}
	}
</style>
