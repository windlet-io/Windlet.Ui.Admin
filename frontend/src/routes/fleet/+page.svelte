<script lang="ts">
	import { onMount } from 'svelte';
	import type { FleetNodes } from '#lib/apiTypes.js';
	import { foldFleet } from '#lib/adminEvents.js';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FleetTable from '#lib/components/FleetTable.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { fleetTotals, sortNodes, touchesFleet, waitingNote } from '#lib/fleetView.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import { rememberNodeNames } from '#lib/state/names.svelte.js';

	const res = new OwnResource<FleetNodes>();
	res.rereadOnFacts(touchesFleet);

	onMount(() => {
		void res.load(undefined, (data) => rememberNodeNames(data.nodes));
		return () => res.dispose();
	});

	const nodes = $derived(sortNodes(foldFleet(res.data?.nodes ?? [], live.fleet, res.readAt)));
	const totals = $derived(fleetTotals(nodes));

	$effect(() => rememberNodeNames(nodes));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="The fleet is for the platform's admins." />

{#if res.data}
	{#if nodes.length === 0}
		<div class="panel">
			<EmptyState title="No node on the platform" description="A node shows here once it is registered, then up or lost as Windlet hears from it." />
		</div>
	{:else}
		<div class="stat-grid">
			<StatTile label="Nodes up" value={`${totals.up} / ${totals.nodes}`} sub={totals.lost > 0 ? `${totals.lost} lost` : 'none lost'} live={totals.up > 0} />
			<StatTile label="Devices busy" value={String(totals.busy)} sub="on nodes that are up" />
			<StatTile label="Devices free" value={String(totals.free)} sub="on nodes that are up" />
			<StatTile label="Orders running" value={String(totals.running)} sub={waitingNote({ running: totals.running, waiting: totals.waiting }, 'on nodes that are up')} live={totals.running > 0} />
		</div>
		<div class="panel">
			<FleetTable {nodes} />
		</div>
	{/if}
{/if}
