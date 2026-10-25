<script lang="ts">
	import { onMount } from 'svelte';
	import { register } from '@teamhanko/hanko-elements';
	import { HANKO_API_URL } from '#lib/config.js';
	import { disconnectLive } from '#lib/state/live.svelte.js';
	import { setUser } from '#lib/state/session.svelte.js';

	onMount(async () => {
		try {
			setUser(null);
			disconnectLive();
			sessionStorage.clear();
			if (HANKO_API_URL) {
				const { hanko } = await register(HANKO_API_URL);
				await hanko.logout();
			}
		} catch {
			window.location.href = '/';
			return;
		}
		window.location.href = '/';
	});
</script>

<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<main class="logout">
	<p>Logging out…</p>
</main>

<style>
	.logout {
		padding: 48px 20px;
		text-align: center;
		color: var(--color-text-med);
	}
</style>
