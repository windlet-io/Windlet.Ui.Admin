<script lang="ts">
	import type { FleetNode } from '#lib/apiTypes.js';
	import { formatBytes, formatCompute, formatNumber, shortId } from '#lib/format.js';
	import { cardMemoryBytes, groupDevices, holdOf, NOT_KNOWN_WHILE_LOST, phaseLabel, profileOf, readingsCaption } from '#lib/fleetView.js';
	import { clock } from '#lib/state/clock.svelte.js';

	let { node }: { node: FleetNode } = $props();

	const cards = $derived(groupDevices(node.devices));
	const caption = $derived(readingsCaption(node, clock.now));
	const hold = (id: string) => holdOf(id, node.orders);

	const reading = (value: number | null, unit: string) => (value === null ? '—' : `${formatNumber(value, 1)}${unit}`);
</script>

<div class="cards">
	{#each cards as card (card.key)}
		<article class="card-block panel">
			<header>
				<span class="name">{card.name}</span>
				{#if caption}<span class="chip" class:warning={node.state === 'lost'} class:neutral={node.state !== 'lost'}>{caption}</span>{/if}
				{#if card.kind === 'mig'}<span class="chip neutral">MIG · {card.devices.length} instances · {formatBytes(cardMemoryBytes(card))}</span>{/if}
			</header>
			<div class="table-scroll">
				<table class="data-table">
					<thead>
						<tr>
							<th>{card.kind === 'mig' ? 'Instance' : 'Device'}</th>
							<th>Compute</th>
							<th class="right">Memory free / total</th>
							<th class="right">Util</th>
							<th class="right">Temp</th>
							<th class="right">Power</th>
							<th>Held by</th>
							<th title="the host owner's own use of the device, as the node reads it">Owner's use</th>
						</tr>
					</thead>
					<tbody>
						{#each card.devices as d (d.id)}
							<tr>
								<td data-label={card.kind === 'mig' ? 'Instance' : 'Device'} class="mono" title={d.id}>{card.kind === 'mig' ? profileOf(d) : shortId(d.id)}{#if card.kind === 'mig'} <span class="muted id">{shortId(d.id)}</span>{/if}</td>
								<td data-label="Compute">{d.compute.map((c) => formatCompute(c)).join(', ')}</td>
								<td data-label="Memory free / total" class="num right">{formatBytes(d.memory.free_bytes)} / {formatBytes(d.memory.total_bytes)}</td>
								<td data-label="Util" class="num right">{reading(d.utilisation_pct, '%')}</td>
								<td data-label="Temp" class="num right">{reading(d.temperature_c, ' °C')}</td>
								<td data-label="Power" class="num right">{reading(d.power_w, ' W')}</td>
								<td data-label="Held by">
									{#if node.state === 'lost'}
										<span class="muted" title={NOT_KNOWN_WHILE_LOST} aria-label={NOT_KNOWN_WHILE_LOST}>—</span>
									{:else if hold(d.id)}
										{@const o = hold(d.id)!}
										<span class="status-line warning" title={o.order}><span class="status-dot warning"></span>{phaseLabel(o.phase)} <span class="mono">{shortId(o.order)}</span></span>
									{:else}
										<span class="muted">No order</span>
									{/if}
								</td>
								<td data-label="Owner's use">
									{#if node.state === 'lost'}
										<span class="muted" title={NOT_KNOWN_WHILE_LOST} aria-label={NOT_KNOWN_WHILE_LOST}>—</span>
									{:else if d.availability?.state === 'busy'}
										<span class="status-line warning"><span class="status-dot warning"></span>Busy</span>
									{:else}
										<span class="status-line success"><span class="status-dot success"></span>Free</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</article>
	{/each}
</div>

<style>
	.cards {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}

	.name {
		font-weight: 600;
	}

	.id {
		display: block;
		font-size: 0.7rem;
		overflow-wrap: anywhere;
	}
</style>
