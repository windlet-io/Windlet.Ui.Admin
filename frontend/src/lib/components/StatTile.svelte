<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		label: string;
		value: string;
		sub?: string;
		href?: string;
		live?: boolean;
		title?: string;
		extra?: Snippet;
	}

	let { label, value, sub = '', href, live = false, title, extra }: Props = $props();
</script>

<svelte:element this={href ? 'a' : 'div'} class="tile" {href} {title}>
	<span class="label">
		{#if live}<span class="status-dot success live" aria-hidden="true"></span>{/if}
		{label}
	</span>
	<span class="value num">{value}</span>
	{#if sub}<span class="sub">{sub}</span>{/if}
	{#if extra}{@render extra()}{/if}
</svelte:element>

<style>
	.tile {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
		box-sizing: border-box;
		padding: 10px 12px;
		background: var(--color-card-bg);
		border: 1px solid var(--color-card-border);
		border-radius: var(--radius-card);
		color: inherit;
	}

	a.tile:hover {
		border-color: var(--color-row-active-border);
		color: inherit;
	}

	.label {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.68rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--color-text-lo);
	}

	.value {
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.sub {
		font-size: 0.74rem;
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}

	@media (min-width: 641px) {
		.value {
			font-size: 1.45rem;
		}
	}
</style>
