<script lang="ts">
	import './hanko-style.css';
	import { onMount } from 'svelte';
	import { register } from '@teamhanko/hanko-elements';
	import { toast } from 'svelte-5-french-toast';
	import { HANKO_API_URL } from '#lib/config.js';
	import { signInDestination } from '#lib/activation.js';

	let { returnTo = '' }: { returnTo?: string } = $props();

	let configured = $state(true);
	let lastError = { message: '', at: 0 };

	function showFlowError(error: { message?: string; code?: string }) {
		const message = error.message || error.code || 'Sign-in failed. Please try again.';
		const now = Date.now();
		if (message === lastError.message && now - lastError.at < 5000) return;
		lastError = { message, at: now };
		toast.error(message);
	}

	onMount(() => {
		if (!HANKO_API_URL) {
			configured = false;
			return;
		}
		const cleanups: (() => void)[] = [];
		let destroyed = false;
		register(HANKO_API_URL)
			.then(({ hanko }) => {
				if (destroyed) return;
				cleanups.push(
					hanko.onAfterStateChange(({ state }) => {
						const error = (state as { error?: { message?: string; code?: string } } | undefined)?.error;
						if (error) showFlowError(error);
					})
				);
				cleanups.push(
					hanko.onSessionCreated(() => {
						window.location.href = signInDestination(returnTo);
					})
				);
			})
			.catch((err) => {
				console.error('Failed to initialise Hanko elements:', err);
				configured = false;
			});
		return () => {
			destroyed = true;
			cleanups.forEach((c) => c());
		};
	});
</script>

{#if configured}
	<hanko-auth mode="login"></hanko-auth>
{:else}
	<p class="unconfigured">Sign-in is not configured here yet (no admin Hanko project). In development, run with MOCK_MODE=true.</p>
{/if}

<style>
	.unconfigured {
		margin: 0;
		padding: 12px;
		border: 1px dashed var(--color-border-light);
		border-radius: var(--radius-card);
		font-size: 0.85rem;
		color: var(--color-text-med);
	}
</style>
