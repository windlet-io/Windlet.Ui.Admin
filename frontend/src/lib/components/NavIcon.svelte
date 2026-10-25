<script lang="ts">
	import type { NavId } from '#lib/navItems.js';

	let { id }: { id: NavId } = $props();
</script>

{#if id === 'fleet'}
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h4v4H7zM14 10h3M14 14h3M6 18v2M18 18v2" />
	</svg>
{/if}
