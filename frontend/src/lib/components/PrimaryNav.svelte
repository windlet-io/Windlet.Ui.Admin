<script lang="ts">
	import { page } from '$app/state';
	import { NAV_ITEMS } from '#lib/navItems.js';
	import NavIcon from './NavIcon.svelte';

	const path = $derived(page.url.pathname);
</script>

<nav class="pnav" aria-label="Primary">
	{#each NAV_ITEMS as item (item.id)}
		<a class="pnav-item" class:active={item.isActive(path)} href={item.href} title={item.label} aria-label={item.label} aria-current={item.isActive(path) ? 'page' : undefined}>
			<NavIcon id={item.id} />
			<span class="pnav-label">{item.label}</span>
		</a>
	{/each}
</nav>

<style>
	.pnav {
		display: none;
	}

	@media (min-width: 768px) {
		.pnav {
			display: flex;
			align-items: center;
			gap: 4px;
		}

		.pnav-item {
			position: relative;
			display: flex;
			align-items: center;
			gap: 8px;
			height: 36px;
			padding: 0 12px;
			border-radius: var(--radius-btn);
			color: var(--color-text-lo);
			font-size: 0.85rem;
			font-weight: 600;
			transition: background 0.15s ease, color 0.15s ease;
		}

		.pnav-item > :global(svg) {
			width: 18px;
			height: 18px;
		}

		.pnav-item:hover,
		.pnav-item:focus-visible {
			background: var(--color-surface-hover);
			color: var(--color-text-hi);
		}

		.pnav-item.active {
			background: var(--color-row-active-bg);
			color: var(--color-accent);
		}
	}

	@media (min-width: 768px) and (max-width: 1023px) {
		.pnav-label {
			display: none;
		}
	}
</style>
