<script lang="ts">
	import { page } from '$app/state';
	import { backLinkOf } from '#lib/navItems.js';

	const back = $derived(backLinkOf(page.url.pathname.replace(/\/$/, '')));
</script>

{#if back}
	<nav class="context-nav" aria-label="Section navigation">
		<div class="inner">
			<a class="back" href={back.href}>
				<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
					<polyline points="15 18 9 12 15 6" />
				</svg>
				{back.label}
			</a>
		</div>
	</nav>
{/if}

<style>
	.context-nav {
		width: 100%;
		background: var(--color-bg-secondary);
		border-bottom: 1px solid var(--color-border);
		overflow-x: auto;
		scrollbar-width: none;
		flex-shrink: 0;
	}

	.context-nav::-webkit-scrollbar {
		display: none;
	}

	.inner {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 0 12px;
		min-height: 42px;
		width: max-content;
		min-width: 100%;
		box-sizing: border-box;
	}

	.back {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 5px 8px;
		font-size: 12px;
		font-weight: 500;
		color: var(--color-text-muted);
		border-radius: var(--radius-btn);
		white-space: nowrap;
	}

	.back:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-primary);
	}

	@media (min-width: 641px) {
		.inner {
			padding: 0 20px;
		}

		.back {
			font-size: 13px;
		}
	}
</style>
