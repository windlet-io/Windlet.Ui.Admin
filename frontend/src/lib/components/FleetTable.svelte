<script lang="ts">
	import type { FleetNode } from '#lib/apiTypes.js';
	import { knownWhileUp, lastSeen, marketLabel, marketNote, NOT_KNOWN_WHILE_LOST, phaseLabel } from '#lib/fleetView.js';
	import { nodeHref } from '#lib/navItems.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import DeviceSummary from './DeviceSummary.svelte';
	import OwnerCell from './OwnerCell.svelte';
	import StateChip from './StateChip.svelte';

	let { nodes }: { nodes: FleetNode[] } = $props();
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				<th>Node</th>
				<th>Owner</th>
				<th>State</th>
				<th>Market</th>
				<th>Last seen</th>
				<th>Devices</th>
				<th class="right">Busy / free</th>
				<th>Running orders</th>
			</tr>
		</thead>
		<tbody>
			{#each nodes as node (node.node_id)}
				{@const known = knownWhileUp(node)}
				<tr>
					<td data-label="Node"><a class="mono name" href={nodeHref(node.node_id)}>{node.name}</a></td>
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
									<li><span class="mono">{order.order}</span> <span class="muted">{order.size ?? ''} · {phaseLabel(order.phase)}</span></li>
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
	.name {
		font-weight: 600;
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
