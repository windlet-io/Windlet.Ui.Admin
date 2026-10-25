<script lang="ts">
	import type { FleetJob } from '#lib/apiTypes.js';
	import { formatDuration, formatTime } from '#lib/format.js';
	import { elapsedSeconds } from '#lib/fleetView.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import PhaseChip from './PhaseChip.svelte';

	let { jobs }: { jobs: FleetJob[] } = $props();
</script>

<div class="table-scroll">
	<table class="data-table">
		<thead>
			<tr>
				<th>Order</th>
				<th>Account</th>
				<th>Size</th>
				<th>Device</th>
				<th>Phase</th>
				<th>Queued</th>
				<th>Started</th>
				<th>Ended</th>
				<th class="right">Run time</th>
				<th>Image</th>
			</tr>
		</thead>
		<tbody>
			{#each jobs as j (j.order)}
				{@const run = elapsedSeconds(j.started_at, j.ended_at, clock.now)}
				<tr>
					<td data-label="Order" class="mono">{j.order}</td>
					<td data-label="Account" class="mono">{j.account}</td>
					<td data-label="Size" class="mono">{j.size ?? '—'}</td>
					<td data-label="Device" class="mono">{j.device ?? '—'}</td>
					<td data-label="Phase"><PhaseChip phase={j.phase} outcome={j.outcome} /></td>
					<td data-label="Queued" class="num">{formatTime(j.queued_at)}</td>
					<td data-label="Started" class="num">{formatTime(j.started_at)}</td>
					<td data-label="Ended" class="num">{formatTime(j.ended_at)}</td>
					<td data-label="Run time" class="num right">{run === null ? '—' : formatDuration(run)}</td>
					<td data-label="Image" class="mono image">{j.image ?? '—'}</td>
				</tr>
				{#if j.reason && j.outcome !== 'finished'}
					<tr class="reason-row">
						<td class="wide muted" data-label="Why" colspan="10">{j.reason}</td>
					</tr>
				{/if}
			{/each}
		</tbody>
	</table>
</div>

<style>
	.reason-row td {
		white-space: normal;
		font-size: 0.78rem;
	}

	.image {
		overflow-wrap: anywhere;
		white-space: normal;
	}
</style>
