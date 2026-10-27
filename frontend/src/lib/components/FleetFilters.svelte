<script lang="ts">
	import {
		FILTER_TEXT_MAX,
		isFiltered,
		MARKET_FILTER_LABEL,
		MARKET_FILTERS,
		NO_FILTER,
		OWNER_FILTER_LABEL,
		OWNER_FILTERS,
		STATE_FILTER_LABEL,
		STATE_FILTERS,
		type FleetFilter
	} from '#lib/fleetView.js';

	let { filter = $bindable(), shown, total }: { filter: FleetFilter; shown: number; total: number } = $props();

	const filtered = $derived(isFiltered(filter));
</script>

<div class="filters" role="search" aria-label="Filter the fleet">
	<input
		class="text"
		type="search"
		aria-label="Find a node by name, id or host account"
		placeholder="Find by name, id or host account"
		autocomplete="off"
		spellcheck="false"
		maxlength={FILTER_TEXT_MAX}
		bind:value={filter.text}
	/>
	<select aria-label="Owner" bind:value={filter.owner}>
		{#each OWNER_FILTERS as value (value)}<option {value}>{OWNER_FILTER_LABEL[value]}</option>{/each}
	</select>
	<select aria-label="State" bind:value={filter.state}>
		{#each STATE_FILTERS as value (value)}<option {value}>{STATE_FILTER_LABEL[value]}</option>{/each}
	</select>
	<select class="market" aria-label="Market status" bind:value={filter.market}>
		{#each MARKET_FILTERS as value (value)}<option {value}>{MARKET_FILTER_LABEL[value]}</option>{/each}
	</select>
</div>

{#if filtered}
	<div class="summary" aria-live="polite">
		<span class="muted num">Showing {shown} of {total} {total === 1 ? 'node' : 'nodes'}</span>
		<button type="button" class="btn-secondary clear" onclick={() => (filter = { ...NO_FILTER })}>Clear filters</button>
	</div>
{/if}

<style>
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 8px;
	}

	.text,
	.market {
		grid-column: 1 / -1;
	}

	input,
	select {
		width: 100%;
		min-width: 0;
		box-sizing: border-box;
		padding: 8px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		font: inherit;
		font-size: 16px;
	}

	.summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 8px;
		font-size: 0.85rem;
	}

	.clear {
		padding: 6px 12px;
		font-size: 0.82rem;
	}

	@media (min-width: 900px) {
		.filters {
			grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr));
		}

		.text,
		.market {
			grid-column: auto;
		}

		input,
		select {
			font-size: 0.9rem;
		}
	}
</style>
