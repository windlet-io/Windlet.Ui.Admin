<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { FleetNodes } from '#lib/apiTypes.js';
	import { foldFleet, withReadings } from '#lib/adminEvents.js';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import FleetFilters from '#lib/components/FleetFilters.svelte';
	import FleetTable from '#lib/components/FleetTable.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { filterNodes, fleetFilterSearch, fleetTotals, orderNodes, parseFleetFilter, parseFleetSort, touchesFleet, waitingNote, type FleetFilter, type FleetSort } from '#lib/fleetView.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import { rememberNodeNames } from '#lib/state/names.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<FleetNodes>();
	res.rereadOnFacts(touchesFleet);

	onMount(() => {
		void res.load(undefined, (data) => rememberNodeNames(data.nodes));
		return () => res.dispose();
	});

	let filter = $state<FleetFilter>(parseFleetFilter(page.url.searchParams));
	let sort = $state<FleetSort>(parseFleetSort(page.url.searchParams));

	afterNavigate(() => {
		const params = new URLSearchParams(window.location.search);
		filter = parseFleetFilter(params);
		sort = parseFleetSort(params);
	});

	$effect(() => {
		const search = fleetFilterSearch(filter, sort);
		if (search !== window.location.search) void goto(`${window.location.pathname}${search}`, { shallow: true, replace: true });
	});

	const all = $derived(withReadings(foldFleet(res.data?.nodes ?? [], live.fleet, res.readAt), live.readings));
	const nodes = $derived(orderNodes(filterNodes(all, filter), sort));
	const totals = $derived(fleetTotals(nodes));
	const fleetPaging = new Paging('fleet');
	const nodesShown = $derived(fleetPaging.of(nodes));

	$effect(() => {
		fleetFilterSearch(filter, sort);
		untrack(() => (fleetPaging.page = 1));
	});

	$effect(() => rememberNodeNames(all));
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="The fleet is for the platform's admins." />

{#if res.data}
	{#if all.length === 0}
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
			<FleetFilters bind:filter bind:sort shown={nodes.length} total={all.length} />
		</div>
		<div class="panel">
			{#if nodes.length === 0}
				<EmptyState title="No node matches these filters" description="Change a filter or clear them to see every node." />
			{:else}
				<FleetTable nodes={nodesShown.items} bind:sort />
				<Pager shown={nodesShown} paging={fleetPaging} label="Pages of nodes" />
			{/if}
		</div>
	{/if}
{/if}
