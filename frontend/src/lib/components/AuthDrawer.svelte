<script lang="ts">
	import { BRAND } from '#lib/config.js';
	import { authDrawer, closeAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import HankoAuth from './HankoAuth.svelte';
</script>

<svelte:window
	onkeydown={(e) => {
		if (e.key === 'Escape' && authDrawer.open) closeAuthDrawer();
	}}
/>

{#if authDrawer.open}
	<button type="button" class="backdrop" aria-label="Close" onclick={closeAuthDrawer}></button>
	<div class="drawer" role="dialog" aria-modal="true" aria-label="Sign in">
		<div class="drawer-header">
			<div class="brand">
				<img src="/assets/logo.svg" alt="" width="22" height="22" />
				<span>{BRAND}</span>
			</div>
			<button type="button" class="icon-btn" onclick={closeAuthDrawer} aria-label="Close">
				<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
					<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
				</svg>
			</button>
		</div>
		<div class="body">
			<HankoAuth returnTo={authDrawer.returnTo} />
		</div>
	</div>
{/if}

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		background: var(--color-backdrop);
		z-index: 1000;
		border: 0;
		padding: 0;
		cursor: default;
	}

	.drawer {
		position: fixed;
		top: 0;
		right: 0;
		height: 100dvh;
		width: 100vw;
		background: var(--color-bg-secondary);
		z-index: 1001;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		box-sizing: border-box;
	}

	@media (min-width: 481px) {
		.drawer {
			width: min(420px, 100vw);
			border-left: 1px solid var(--color-border);
		}
	}

	.drawer-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid var(--color-border);
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		font-weight: 600;
	}




	.body {
		padding: 24px 20px;
		flex: 1;
	}

</style>
