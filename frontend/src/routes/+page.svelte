<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Header from '#lib/components/Header.svelte';
	import SignInRequired from '#lib/components/SignInRequired.svelte';
	import { BRAND } from '#lib/config.js';
	import { VISITORS_HREF } from '#lib/navItems.js';
	import { ensureUserLoaded, whenSessionResolved } from '#lib/state/session.svelte.js';

	let anonymous = $state(false);

	onMount(async () => {
		void ensureUserLoaded();
		const state = await whenSessionResolved();
		if (state === 'authenticated') await goto(VISITORS_HREF, { replace: true });
		else anonymous = true;
	});
</script>

<svelte:head>
	<title>{BRAND}</title>
</svelte:head>

<div class="public">
	<Header title={BRAND} subtitle="GPU fleet" titleAs="p" />
	{#if anonymous}
		<main class="content">
			<SignInRequired title="Sign in to {BRAND}" body="The fleet is for the platform's admins." />
		</main>
	{/if}
</div>

<style>
	.public {
		min-height: calc(100dvh - var(--beta-bar-height, 0px));
		background: var(--color-canvas);
	}

	.content {
		padding: 12px;
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
		}
	}
</style>
