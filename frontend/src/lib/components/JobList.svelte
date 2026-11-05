<script lang="ts">
	import type { Device, FleetJob } from '#lib/apiTypes.js';
	import { formatDuration, formatTime, imageParts, shortId } from '#lib/format.js';
	import { deviceLabel, elapsedSeconds, orderedAs } from '#lib/fleetView.js';
	import { clock } from '#lib/state/clock.svelte.js';
	import PhaseChip from './PhaseChip.svelte';

	let { jobs, devices = [] }: { jobs: FleetJob[]; devices?: Device[] } = $props();
</script>

<ul class="jobs">
	{#each jobs as j (j.order)}
		{@const run = elapsedSeconds(j.started_at, j.ended_at, clock.now)}
		<li class="job">
			<div class="top">
				<PhaseChip phase={j.phase} outcome={j.outcome} />
				{#if orderedAs(j)}<span class="chip neutral">{orderedAs(j)}</span>{/if}
				<span class="run num" title="Run time">{run === null ? '—' : formatDuration(run)}</span>
			</div>
			<p class="image mono" title={j.image ?? undefined}>
				{#if j.image}{#each imageParts(j.image) as part, i (i)}{part}<wbr />{/each}{:else}<span class="muted">no image</span>{/if}
			</p>
			<dl class="meta">
				<div><dt>Order</dt><dd class="mono" title={j.order}>{shortId(j.order)}</dd></div>
				<div><dt>Account</dt><dd class="mono" title={j.account}>{shortId(j.account)}</dd></div>
				<div><dt>Device</dt><dd class="mono" title={j.device ?? undefined}>{#if j.device}{deviceLabel(j.device, devices)}{#if deviceLabel(j.device, devices) !== shortId(j.device)}<span class="muted id">{shortId(j.device)}</span>{/if}{:else}—{/if}</dd></div>
				<div><dt>Queued</dt><dd class="num">{formatTime(j.queued_at)}</dd></div>
				<div><dt>Started</dt><dd class="num">{formatTime(j.started_at)}</dd></div>
				<div><dt>Ended</dt><dd class="num">{formatTime(j.ended_at)}</dd></div>
			</dl>
			{#if j.reason && j.outcome !== 'finished'}<p class="reason">{j.reason}</p>{/if}
		</li>
	{/each}
</ul>

<style>
	.jobs {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
	}

	.job {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
		padding: 12px 0;
		border-bottom: 1px solid var(--color-border);
	}

	.job:first-child {
		padding-top: 0;
	}

	.job:last-child {
		border-bottom: 0;
	}

	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}

	.run {
		margin-left: auto;
		font-size: 0.82rem;
		color: var(--color-text-muted);
	}

	.image {
		margin: 0;
		font-size: 0.82rem;
		color: var(--color-text-hi);
		overflow-wrap: anywhere;
	}

	.meta {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px 16px;
	}

	.meta div {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	dt {
		font-size: 0.66rem;
		font-weight: 600;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--color-text-lo);
	}

	dd {
		margin: 0;
		font-size: 0.8rem;
		overflow-wrap: anywhere;
	}

	.id {
		display: block;
		font-size: 0.7rem;
	}

	.reason {
		margin: 0;
		padding: 6px 10px;
		font-size: 0.78rem;
		color: var(--color-text-muted);
		background: var(--color-surface-tint);
		border-radius: var(--radius-card);
		overflow-wrap: anywhere;
	}

	@media (min-width: 641px) {
		.meta {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	@media (min-width: 1024px) {
		.meta {
			grid-template-columns: repeat(6, minmax(0, 1fr));
		}
	}
</style>
