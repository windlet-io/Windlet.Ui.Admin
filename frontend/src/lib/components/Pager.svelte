<script lang="ts">
	import { onMount } from 'svelte';
	import { PAGE_SIZES, pagerShown, type Paged } from '#lib/paging.js';
	import type { Paging } from '#lib/state/paging.svelte.js';

	interface More {
		has: boolean;
		reading: boolean;
		read: () => Promise<void>;
	}

	interface Props {
		shown: Paged<unknown>;
		paging: Paging;
		label: string;
		more?: More;
		onpage?: (page: number) => void;
	}

	let { shown, paging, label, more, onpage }: Props = $props();

	const canReadOn = $derived(shown.next === null && (more?.has ?? false));

	onMount(() => paging.restore());

	$effect(() => {
		if (paging.page !== shown.page) paging.page = shown.page;
	});

	function go(page: number): void {
		paging.page = page;
		onpage?.(page);
	}

	async function next(): Promise<void> {
		if (shown.next !== null) return go(shown.next);
		if (!more?.has || more.reading) return;
		const page = shown.page;
		await more.read();
		go(page + 1);
	}
</script>

{#if pagerShown(shown.total) || canReadOn}
	<nav class="pager" aria-label={label}>
		<span class="muted num">{shown.first}–{shown.last} of {shown.total}{more?.has ? '+' : ''}</span>
		<label class="size">
			<span class="muted">Rows</span>
			<select aria-label="Rows a page" value={String(paging.size)} onchange={(e) => paging.choose(Number(e.currentTarget.value))}>
				{#each PAGE_SIZES as size (size)}<option value={String(size)}>{size}</option>{/each}
			</select>
		</label>
		<button type="button" class="btn-secondary" disabled={shown.previous === null} onclick={() => shown.previous && go(shown.previous)}>Previous</button>
		<span class="num" aria-current="page">Page {shown.page} of {shown.pages}{more?.has ? '+' : ''}</span>
		<button type="button" class="btn-secondary" disabled={(shown.next === null && !canReadOn) || (canReadOn && more?.reading)} onclick={next}>{canReadOn && more?.reading ? 'Reading…' : 'Next'}</button>
	</nav>
{/if}

<style>
	.pager {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: flex-end;
		gap: 8px 12px;
		margin-top: 12px;
		font-size: 0.82rem;
	}

	.pager .muted.num {
		margin-right: auto;
	}

	.size {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.size select {
		padding: 4px 6px;
		font: inherit;
		color: var(--color-text-hi);
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: 6px;
	}

	.pager button {
		padding: 5px 10px;
		font-size: 0.78rem;
	}
</style>
