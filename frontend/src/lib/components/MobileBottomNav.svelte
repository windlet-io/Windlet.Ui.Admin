<script lang="ts">
	import { page } from '$app/state';
	import { NAV_ITEMS } from '#lib/navItems.js';
	import NavIcon from './NavIcon.svelte';

	const path = $derived(page.url.pathname);
</script>

<nav class="mbn" aria-label="Primary">
	{#each NAV_ITEMS as item (item.id)}
		<a class="mbn-tab" class:active={item.isActive(path)} href={item.href} aria-label={item.label} aria-current={item.isActive(path) ? 'page' : undefined}>
			<NavIcon id={item.id} />
			<span>{item.label}</span>
		</a>
	{/each}
</nav>

<style>
	.mbn {
		display: flex;
		flex-shrink: 0;
		align-items: stretch;
		background: var(--color-bg-secondary);
		border-top: 1px solid var(--color-border);
		padding-bottom: env(safe-area-inset-bottom);
		position: sticky;
		bottom: 0;
		z-index: 20;
	}

	.mbn-tab {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 3px;
		padding: 8px 4px 6px;
		color: var(--color-text-lo);
		font-size: 0.66rem;
		font-weight: 600;
		letter-spacing: 0.02em;
		min-height: 54px;
		min-width: 0;
	}

	.mbn-tab > :global(svg) {
		width: 20px;
		height: 20px;
	}

	.mbn-tab span {
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mbn-tab.active {
		color: var(--color-accent);
	}

	@media (min-width: 768px) {
		.mbn {
			display: none;
		}
	}
</style>
