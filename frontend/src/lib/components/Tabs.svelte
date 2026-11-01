<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';

	interface Tab {
		id: string;
		label: string;
		count?: number | null;
		pending?: boolean;
	}

	interface Props {
		tabs: Tab[];
		active: string;
		label?: string;
		inAddress?: boolean;
	}

	let { tabs, active = $bindable(), label = 'Sections', inAddress = true }: Props = $props();

	let strip: HTMLDivElement | undefined = $state();

	onMount(() => {
		if (!inAddress) return;
		const fromHash = location.hash.replace(/^#/, '');
		if (fromHash && tabs.some((t) => t.id === fromHash)) active = fromHash;
	});

	function select(id: string, focus = false) {
		active = id;
		if (inAddress) goto(`#${id}`, { shallow: true, replace: true }).catch(() => undefined);
		const el = strip?.querySelector<HTMLElement>(`[data-tab="${id}"]`);
		el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
		if (focus) el?.focus();
	}

	function onKey(e: KeyboardEvent) {
		const n = tabs.length;
		if (n === 0) return;
		const i = Math.max(0, tabs.findIndex((t) => t.id === active));
		const pick = (j: number) => tabs[(j + n) % n]?.id;
		let next: string | undefined;
		if (e.key === 'ArrowRight') next = pick(i + 1);
		else if (e.key === 'ArrowLeft') next = pick(i - 1);
		else if (e.key === 'Home') next = tabs[0]?.id;
		else if (e.key === 'End') next = tabs[n - 1]?.id;
		if (!next) return;
		e.preventDefault();
		select(next, true);
	}
</script>

<div class="tabs" role="tablist" tabindex="-1" aria-label={label} bind:this={strip} onkeydown={onKey}>
	{#each tabs as t (t.id)}
		<button
			class="tab"
			type="button"
			role="tab"
			data-tab={t.id}
			id={`tab-${t.id}`}
			aria-selected={active === t.id}
			aria-controls={`panel-${t.id}`}
			tabindex={active === t.id ? 0 : -1}
			onclick={() => select(t.id)}
		>
			<span>{t.label}</span>
			{#if t.count !== undefined && t.count !== null}<span class="count">{t.count}</span>{/if}
			{#if t.pending}<span class="status-dot warning live" title="In progress"></span>{/if}
		</button>
	{/each}
</div>

<style>
	.tabs {
		display: flex;
		gap: 2px;
		width: 100%;
		box-sizing: border-box;
		overflow-x: auto;
		scrollbar-width: none;
		border-bottom: 1px solid var(--color-border);
	}

	.tabs::-webkit-scrollbar {
		display: none;
	}

	.tab {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 44px;
		padding: 8px 12px;
		margin-bottom: -1px;
		font-size: 0.85rem;
		font-weight: 500;
		color: var(--color-text-med);
		border-bottom: 2px solid transparent;
		white-space: nowrap;
	}

	.tab:hover {
		color: var(--color-text-hi);
	}

	.tab[aria-selected='true'] {
		color: var(--color-accent);
		border-bottom-color: var(--color-accent);
	}

	.count {
		font-size: 0.7rem;
		font-weight: 600;
		padding: 0 6px;
		border-radius: 10px;
		background: var(--color-surface-subtle);
		color: var(--color-text-med);
	}

	@media (min-width: 769px) {
		.tab {
			padding: 8px 16px;
		}
	}
</style>
