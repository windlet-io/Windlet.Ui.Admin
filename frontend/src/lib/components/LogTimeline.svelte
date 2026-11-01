<script lang="ts">
	import type { LogBucket } from '#lib/apiTypes.js';
	import { bucketAt, bucketLabel, bucketTip } from '#lib/logFilter.js';

	let { points, bucket }: { points: LogBucket[]; bucket: string } = $props();

	const HEIGHT = 140;
	const BOTTOM = 18;
	const PLOT = HEIGHT - BOTTOM;

	let width = $state(600);
	let hovered = $state<LogBucket | null>(null);

	const step = $derived(points.length > 0 ? width / points.length : width);
	const barWidth = $derived(Math.max(1, step - (step > 4 ? 2 : 0)));
	const top = $derived(Math.max(1, ...points.map((p) => p.lines)));
	const first = $derived(points[0]);
	const middle = $derived(points[Math.floor(points.length / 2)]);
	const last = $derived(points[points.length - 1]);

	function hover(e: PointerEvent & { currentTarget: HTMLElement }): void {
		const box = e.currentTarget.getBoundingClientRect();
		const index = bucketAt(e.clientX - box.left, box.width, points.length);
		hovered = index === null ? null : (points[index] ?? null);
	}
</script>

<section class="timeline">
	<h2 class="section-title heading">
		<span>Lines per {bucket === '1m' ? 'minute' : '30 minutes'}</span>
		<span class="legend"><span class="key lines"></span>Lines <span class="key errors"></span>Errors</span>
	</h2>
	<div class="plot" role="presentation" bind:clientWidth={width} onpointermove={hover} onpointerdown={hover} onpointerleave={() => (hovered = null)}>
		<svg {width} height={HEIGHT} role="img" aria-label="Lines and errors over the window">
			{#each points as point, i (point.at)}
				{#if point.lines > 0}
					<rect class="lines" x={i * step} y={PLOT - (point.lines / top) * PLOT} width={barWidth} height={(point.lines / top) * PLOT} />
				{/if}
				{#if point.errors > 0}
					<rect class="errors" x={i * step} y={PLOT - Math.max((point.errors / top) * PLOT, 2)} width={barWidth} height={Math.max((point.errors / top) * PLOT, 2)} />
				{/if}
			{/each}
			<line class="axis" x1="0" x2={width} y1={PLOT} y2={PLOT} />
			{#if first && middle && last}
				<text class="tick" x="0" y={HEIGHT - 4} text-anchor="start">{bucketLabel(first.at, bucket)}</text>
				<text class="tick" x={width / 2} y={HEIGHT - 4} text-anchor="middle">{bucketLabel(middle.at, bucket)}</text>
				<text class="tick" x={width} y={HEIGHT - 4} text-anchor="end">{bucketLabel(last.at, bucket)}</text>
			{/if}
		</svg>
		{#if hovered}
			<div class="tip">{bucketTip(hovered, bucket)}</div>
		{/if}
	</div>
</section>

<style>
	.timeline {
		min-width: 0;
	}

	.heading {
		flex-wrap: wrap;
		justify-content: space-between;
	}

	.legend {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 0.8rem;
		font-weight: 400;
		letter-spacing: 0;
		text-transform: none;
	}

	.key {
		display: inline-block;
		width: 10px;
		height: 10px;
		border-radius: 2px;
	}

	.key.lines {
		background: var(--viz-cat-1);
	}

	.key.errors {
		background: var(--color-danger);
	}

	.plot {
		position: relative;
		width: 100%;
		min-width: 0;
		touch-action: pan-y;
	}

	svg {
		display: block;
	}

	rect.lines {
		fill: var(--viz-cat-1);
	}

	rect.errors {
		fill: var(--color-danger);
	}

	.axis {
		stroke: var(--color-border);
	}

	.tick {
		fill: var(--color-text-med);
		font-size: 10px;
	}

	.tip {
		position: absolute;
		top: 0;
		right: 0;
		max-width: 100%;
		box-sizing: border-box;
		padding: 2px 8px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-chip);
		background: var(--color-modal-bg);
		color: var(--color-text-hi);
		font-size: 0.75rem;
		pointer-events: none;
	}
</style>
