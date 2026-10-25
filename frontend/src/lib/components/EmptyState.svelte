<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		title?: string;
		description?: string;
		children?: Snippet;
	}

	let { title = 'Nothing here yet', description = '', children }: Props = $props();
</script>

<div class="empty-state">
	<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h4v4H7z" />
	</svg>
	<p class="title">{title}</p>
	{#if description}<p class="description">{description}</p>{/if}
	{#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 28px 12px;
		text-align: center;
		box-sizing: border-box;
		width: 100%;
	}

	.icon {
		width: 32px;
		height: 32px;
		color: var(--color-text-xlo);
		margin-bottom: 10px;
	}

	.title {
		margin: 0 0 4px;
		font-size: 0.95rem;
		font-weight: 600;
		color: var(--color-text-primary);
	}

	.description {
		margin: 0;
		max-width: 440px;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	.actions {
		margin-top: 14px;
	}
</style>
