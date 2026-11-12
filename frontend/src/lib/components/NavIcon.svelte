<script lang="ts">
	import type { NavId } from '#lib/navItems.js';

	let { id }: { id: NavId } = $props();
</script>

{#if id === 'visitors'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M4 19h16M6 16l4-5 3 3 5-7" />
	</svg>
{:else if id === 'fleet'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h4v4H7zM14 10h3M14 14h3M6 18v2M18 18v2" />
	</svg>
{:else if id === 'support'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M21 12a8 8 0 0 1-8 8H4l2.2-3.1A8 8 0 1 1 21 12z" />
	</svg>
{:else if id === 'logs'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M4 6h1M4 12h1M4 18h1M9 6h11M9 12h11M9 18h7" />
	</svg>
{:else if id === 'menu'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" />
	</svg>
{:else if id === 'prices'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<circle cx="12" cy="12" r="9" /><path d="M15.5 8.5A4 4 0 0 0 9 11.5v1a4 4 0 0 0 6.5 3M7 11h6M7 13.5h6" />
	</svg>
{:else if id === 'settings'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" />
	</svg>
{/if}
