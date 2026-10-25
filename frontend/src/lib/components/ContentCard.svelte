<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		badge?: string;
		actions?: Snippet;
		children?: Snippet;
	}

	let { title = '', subtitle = '', badge = '', actions, children }: Props = $props();
</script>

<section class="card">
	{#if title || badge || actions}
		<header class="card-header">
			<div class="card-heading">
				{#if title}<h2 class="card-title">{title}</h2>{/if}
				{#if subtitle}<p class="card-subtitle">{subtitle}</p>{/if}
			</div>
			<div class="card-side">
				{#if badge}<span class="chip neutral">{badge}</span>{/if}
				{#if actions}{@render actions()}{/if}
			</div>
		</header>
	{/if}
	{#if children}{@render children()}{/if}
</section>

<style>
	.card {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
		background: var(--color-card-bg);
		border: 1px solid var(--color-card-border);
		border-radius: var(--radius-card);
		padding: 12px;
	}

	.card-header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 10px;
		margin-bottom: 10px;
	}

	.card-heading {
		min-width: 0;
	}

	.card-title {
		margin: 0;
		font-size: 0.82rem;
		font-weight: 700;
		color: var(--color-text-primary);
	}

	.card-subtitle {
		margin: 2px 0 0;
		font-size: 0.78rem;
		color: var(--color-text-lo);
	}

	.card-side {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	@media (min-width: 641px) {
		.card {
			padding: 16px;
		}
	}
</style>
