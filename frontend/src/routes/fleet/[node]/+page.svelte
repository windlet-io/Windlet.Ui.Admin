<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { FleetNodeDetail } from '#lib/apiTypes.js';
	import { foldFleetNode, withNodeReadings } from '#lib/adminEvents.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import DeviceCards from '#lib/components/DeviceCards.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import JobList from '#lib/components/JobList.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import OwnerCell from '#lib/components/OwnerCell.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { formatDate, formatTime, shortBuild } from '#lib/format.js';
	import { BUILD_NOT_REPORTED, jobsNote, knownWhileUp, lastSeen, linkTile, marketLabel, marketNote, NODE_STATE_LABEL, NOT_KNOWN_WHILE_LOST, orderCounts, touchesNode, waitingNote } from '#lib/fleetView.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { isOffersFact } from '#lib/menuView.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import { live } from '#lib/state/live.svelte.js';
	import { rememberNodeNames } from '#lib/state/names.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';

	const res = new OwnResource<FleetNodeDetail>();
	res.rereadOnFacts((fact) => touchesNode(fact, page.params.node ?? '') || isOffersFact(fact));

	onMount(() => {
		void res.load(undefined, (data) => rememberNodeNames([data.node]));
		return () => res.dispose();
	});

	const detail = $derived(res.data ? withNodeReadings(foldFleetNode(res.data, live.fleet, res.readAt), live.readings) : null);
	const jobPaging = new Paging('node-jobs');
	const jobsShown = $derived(jobPaging.of(detail?.jobs ?? []));
	const known = $derived(detail ? knownWhileUp(detail.node) : null);
	const counts = $derived(orderCounts(known?.orders ?? []));
	const link = $derived(detail ? linkTile(detail.node) : null);
</script>

<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load()} signInBody="The fleet is for the platform's admins." />

{#if detail}
	{@const n = detail.node}
	<div class="page">
		<div class="stat-grid">
			<StatTile label="State" value={NODE_STATE_LABEL[n.state]} sub={lastSeen(n, clock.now)} live={n.state === 'up'} />
			<StatTile label="Market" value={marketLabel(n)} sub={marketNote(n)} />
			<StatTile label="Build" value={n.build ? shortBuild(n.build) : '—'} title={n.build ?? undefined} sub={n.build ? 'the commit it was built from' : BUILD_NOT_REPORTED} />
			<StatTile label="Registered" value={formatDate(n.registered_at)} sub={n.driver ? `driver ${n.driver}` : 'no driver reported'} />
			<StatTile label="Download" value={link?.value ?? '—'} sub={link?.sub ?? ''} title="from the platform's registry, measured when the node started" />
			<StatTile label="Devices busy / free" value={known ? `${known.occupancy.busy} / ${known.occupancy.free}` : '—'} sub={known ? 'held by an order or used by its owner' : NOT_KNOWN_WHILE_LOST} />
			<StatTile label="Orders running" value={known ? String(counts.running) : '—'} sub={known ? waitingNote(counts, 'on this node now') : NOT_KNOWN_WHILE_LOST} live={counts.running > 0} />
		</div>

		<ContentCard title="Owner">
			<OwnerCell owner={n.owner} />
		</ContentCard>

		<ContentCard title="Devices" subtitle={`${n.devices.length} reported by ${n.name}`}>
			{#if n.devices.length === 0}
				<EmptyState title="No device reported" description="Its devices show here once the node reports its first readings." />
			{:else}
				<DeviceCards node={n} />
			{/if}
		</ContentCard>

		<ContentCard title="Jobs" subtitle="Running first, then the most recent" info>
			{#if detail.jobs.length === 0}
				<EmptyState title="Nothing has run here" description="An order placed on this node shows here, from queued to ended." />
			{:else}
				<JobList jobs={jobsShown.items} devices={n.devices} />
				<Pager shown={jobsShown} paging={jobPaging} label="Pages of jobs" />
				{#if jobsNote(detail)}<p class="muted note">{jobsNote(detail)}</p>{/if}
			{/if}
		</ContentCard>

		<ContentCard title="Node key" subtitle="The key's label and use; never the key" info>
			{#if detail.key}
				<dl class="key">
					<div><dt>Label</dt><dd class="mono">{detail.key.label}</dd></div>
					<div><dt>Created</dt><dd>{formatTime(detail.key.created_at)}</dd></div>
					<div><dt>Last used</dt><dd>{detail.key.last_used_at ? formatTime(detail.key.last_used_at) : 'never'}</dd></div>
					{#if detail.key.revoked_at}<div><dt>Revoked</dt><dd>{formatTime(detail.key.revoked_at)}</dd></div>{/if}
				</dl>
			{:else}
				<EmptyState title="No key held" description="The node has no key yet." />
			{/if}
		</ContentCard>
	</div>
{/if}

<style>
	.page {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.note {
		margin: 8px 0 0;
		font-size: 0.8rem;
	}

	.key {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
		gap: 12px;
	}

	.key div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	dt {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	dd {
		margin: 0;
	}
</style>
