<script lang="ts">
	import { onMount } from 'svelte';
	import { connectivity, startConnectivityProbe } from '#lib/state/connectivity.svelte.js';

	onMount(() => startConnectivityProbe());
</script>

{#if connectivity.degraded}
	<div class="banner" role="status" aria-live="polite">
		<span>Connectivity issues: some data may be out of date. Reconnecting…</span>
		<span class="spinner" aria-hidden="true"></span>
	</div>
{/if}

<style>
	.banner {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 10000;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 4px 8px;
		background: #f59e0b;
		color: #1a1206;
		font-size: 0.72rem;
		font-weight: 600;
		text-align: center;
		box-sizing: border-box;
	}

	.spinner {
		width: 12px;
		height: 12px;
		flex: 0 0 auto;
		border: 2px solid rgba(26, 18, 6, 0.3);
		border-top-color: #1a1206;
		border-radius: 50%;
		animation: spin 0.9s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (min-width: 601px) {
		.banner {
			font-size: 0.8rem;
		}
	}
</style>
