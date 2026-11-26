<script lang="ts">
	import type { Snippet } from 'svelte';
	import InfoToggle from '#lib/components/InfoToggle.svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		badge?: string;
		info?: boolean;
		actions?: Snippet;
		children?: Snippet;
	}

	let { title = '', subtitle = '', badge = '', info = false, actions, children }: Props = $props();

	const id = $props.id();
	let shown = $state(false);
</script>

<section class="card">
	{#if title || badge || actions}
		<header class="card-header">
			<div class="card-heading">
				{#if title}
					<div class="card-title-row">
						<h2 class="card-title">{title}</h2>
						{#if info && subtitle}
							<InfoToggle {shown} controls={`${id}-about`} label={shown ? `Hide what ${title} shows` : `What ${title} shows`} ontoggle={() => (shown = !shown)} />
						{/if}
					</div>
				{/if}
				{#if subtitle && (!info || shown)}<p class="card-subtitle" id={`${id}-about`}>{subtitle}</p>{/if}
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

	.card-title-row {
		display: flex;
		align-items: center;
		gap: 6px;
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
