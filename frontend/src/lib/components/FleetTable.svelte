<script lang="ts">
	import type { FleetNode } from '#lib/apiTypes.js';
	import { shortBuild, shortId } from '#lib/format.js';
	import { BUILD_NOT_REPORTED, DEFAULT_SORT, knownWhileUp, lastSeen, marketLabel, marketNote, nextSort, NOT_KNOWN_WHILE_LOST, orderedAs, phaseLabel, SORT_KEYS, SORT_LABEL, type FleetSort, type SortKey } from '#lib/fleetView.js';
	import { nodeHref } from '#lib/navItems.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import DeviceSummary from './DeviceSummary.svelte';
	import OwnerCell from './OwnerCell.svelte';
	import StateChip from './StateChip.svelte';

	let { nodes, sort = $bindable(DEFAULT_SORT) }: { nodes: FleetNode[]; sort?: FleetSort } = $props();

	const RIGHT: ReadonlySet<SortKey> = new Set(['busy']);

	function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
		return sort.key !== key ? 'none' : sort.dir === 'asc' ? 'ascending' : 'descending';
	}
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				{#each SORT_KEYS as key (key)}
					<th class:right={RIGHT.has(key)} aria-sort={ariaSort(key)}>
						<button type="button" class="sort" class:active={sort.key === key} onclick={() => (sort = nextSort(sort, key))}>
							{SORT_LABEL[key]}<span class="arrow" aria-hidden="true">{sort.key === key ? (sort.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
						</button>
					</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each nodes as node (node.node_id)}
				{@const known = knownWhileUp(node)}
				<tr>
					<td data-label="Node"><a class="mono name" href={nodeHref(node.node_id)}>{node.name}</a><span class="build mono muted" title={node.build ?? undefined}>{node.build ? `build ${shortBuild(node.build)}` : BUILD_NOT_REPORTED}</span></td>
					<td data-label="Owner"><OwnerCell owner={node.owner} /></td>
					<td data-label="State"><StateChip state={node.state} /></td>
					<td data-label="Market" title={marketNote(node)}>{marketLabel(node)}</td>
					<td data-label="Last seen" class="num">{lastSeen(node, clock.now)}</td>
					<td data-label="Devices"><DeviceSummary devices={node.devices} /></td>
					<td data-label="Busy / free" class="num right">{#if known}{known.occupancy.busy} / {known.occupancy.free}{:else}<span class="muted" title={NOT_KNOWN_WHILE_LOST} aria-label={NOT_KNOWN_WHILE_LOST}>—</span>{/if}</td>
					<td data-label="Running orders">
						{#if !known}
							<span class="muted" title={NOT_KNOWN_WHILE_LOST} aria-label={NOT_KNOWN_WHILE_LOST}>—</span>
						{:else if known.orders.length === 0}
							<span class="muted">none</span>
						{:else}
							<ul class="orders">
								{#each known.orders as order (order.order)}
									<li><span class="mono" title={order.order}>{shortId(order.order)}</span> <span class="muted">{orderedAs(order)} · {phaseLabel(order.phase)}</span></li>
								{/each}
							</ul>
						{/if}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.sort {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-transform: inherit;
		cursor: pointer;
	}

	.sort:hover,
	.sort.active {
		color: var(--color-text-hi);
	}

	.sort:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
		border-radius: 2px;
	}

	.arrow {
		font-size: 0.6rem;
		opacity: 0.5;
	}

	.sort.active .arrow {
		opacity: 1;
		color: var(--color-accent);
	}

	.name {
		font-weight: 600;
	}

	.build {
		display: block;
		font-size: 0.72rem;
	}

	.orders {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 0.82rem;
	}
</style>
