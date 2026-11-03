<script lang="ts">
	import { PAGE_SIZES, pagerShown, pageWords, rangeWords, type Paged } from '#lib/paging.js';
	import type { Paging, ReadOn } from '#lib/state/paging.svelte.js';

	interface Props {
		shown: Paged<unknown>;
		paging: Paging;
		label: string;
		more?: ReadOn;
		onpage?: (page: number) => void;
	}

	let { shown, paging, label, more, onpage }: Props = $props();

	const hasMore = $derived(more?.has ?? false);
	const canReadOn = $derived(shown.next === null && hasMore);

	$effect(() => {
		if (paging.page !== shown.page) paging.page = shown.page;
	});

	function back(): void {
		if (shown.previous === null) return;
		paging.page = shown.previous;
		onpage?.(paging.page);
	}

	async function next(): Promise<void> {
		const page = await paging.next(shown, more);
		if (page !== null) onpage?.(page);
	}
</script>

{#if pagerShown(shown.total) || canReadOn}
	<nav class="pager" aria-label={label}>
		<span class="muted num">{rangeWords(shown, hasMore)}</span>
		<label class="size">
			<span class="muted">Rows</span>
			<select aria-label="Rows a page" value={String(paging.size)} onchange={(e) => paging.choose(Number(e.currentTarget.value))}>
				{#each PAGE_SIZES as size (size)}<option value={String(size)}>{size}</option>{/each}
			</select>
		</label>
		<button type="button" class="btn-secondary" disabled={shown.previous === null} onclick={back}>Previous</button>
		<span class="num" aria-current="page">{pageWords(shown, hasMore)}</span>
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
