<script lang="ts">
	import type { LogBucket } from '#lib/apiTypes.js';
	import { bucketAt, bucketLabel, bucketTip, compactCount, tickIndexes, timelinePath, timelineScale, timelineX, timelineY } from '#lib/logFilter.js';

	let { points, bucket }: { points: LogBucket[]; bucket: string } = $props();

	const HEIGHT = 200;
	const LEFT = 40;
	const RIGHT = 8;
	const TOP = 8;
	const BOTTOM = 20;
	const PLOT = HEIGHT - TOP - BOTTOM;

	let width = $state(600);
	let hovered = $state<number | null>(null);

	const inner = $derived(Math.max(1, width - LEFT - RIGHT));
	const scale = $derived(timelineScale(points.map((p) => p.lines)));
	const linesPath = $derived(timelinePath(points.map((p) => p.lines), scale.ceiling, inner, PLOT));
	const errorsPath = $derived(points.some((p) => p.errors > 0) ? timelinePath(points.map((p) => p.errors), scale.ceiling, inner, PLOT) : '');
	const labels = $derived(tickIndexes(points.length, width < 480 ? 3 : 5));
	const shown = $derived(hovered === null ? undefined : points[hovered]);

	function x(index: number): number {
		return timelineX(index, points.length, inner);
	}

	function y(value: number): number {
		return timelineY(value, scale.ceiling, PLOT);
	}

	function hover(e: PointerEvent & { currentTarget: HTMLElement }): void {
		hovered = bucketAt(e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT, inner, points.length);
	}
</script>

<section class="timeline panel">
	<h2 class="section-title heading">
		<span>Lines per {bucket === '1m' ? 'minute' : '30 minutes'}</span>
		<span class="legend"><span class="key lines"></span>Lines <span class="key errors"></span>Errors</span>
	</h2>
	<div class="plot" role="presentation" bind:clientWidth={width} onpointermove={hover} onpointerdown={hover} onpointerleave={() => (hovered = null)}>
		<svg {width} height={HEIGHT} role="img" aria-label="Lines and errors over the window">
			<g transform="translate({LEFT},{TOP})">
				{#each scale.ticks as tick (tick)}
					<line class="grid" x1="0" x2={inner} y1={y(tick)} y2={y(tick)} />
					<text class="tick" x="-6" y={y(tick) + 3} text-anchor="end">{compactCount(tick)}</text>
				{/each}
				{#each labels as index, i (index)}
					{@const point = points[index]}
					{#if point}
						<text class="tick" x={x(index)} y={PLOT + 14} text-anchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'}>{bucketLabel(point.at, bucket)}</text>
					{/if}
				{/each}
				<path class="lines" d={linesPath} />
				{#if errorsPath}
					<path class="errors" d={errorsPath} />
				{/if}
				{#if hovered !== null && shown}
					<line class="cross" x1={x(hovered)} x2={x(hovered)} y1="0" y2={PLOT} />
					<circle class="dot lines" cx={x(hovered)} cy={y(shown.lines)} r="4" />
					{#if shown.errors > 0}
						<circle class="dot errors" cx={x(hovered)} cy={y(shown.errors)} r="4" />
					{/if}
				{/if}
			</g>
		</svg>
		{#if hovered !== null && shown}
			<div class="tip" class:flipped={x(hovered) > inner / 2} style:left="{LEFT + x(hovered)}px">{bucketTip(shown, bucket)}</div>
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

	path {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}

	path.lines {
		stroke: var(--viz-cat-1);
	}

	path.errors {
		stroke: var(--color-danger);
	}

	.grid {
		stroke: var(--color-border);
	}

	.cross {
		stroke: var(--color-text-med);
		stroke-dasharray: 3 3;
	}

	.dot {
		stroke: var(--color-card-bg);
		stroke-width: 2;
	}

	.dot.lines {
		fill: var(--viz-cat-1);
	}

	.dot.errors {
		fill: var(--color-danger);
	}

	.tick {
		fill: var(--color-text-med);
		font-size: 10px;
	}

	.tip {
		position: absolute;
		top: 0;
		margin-left: 8px;
		padding: 2px 8px;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-chip);
		background: var(--color-modal-bg);
		color: var(--color-text-hi);
		font-size: 0.75rem;
		white-space: nowrap;
		pointer-events: none;
	}

	.tip.flipped {
		margin-left: -8px;
		transform: translateX(-100%);
	}

	@media (min-width: 900px) {
		.timeline {
			flex: 1 1 360px;
		}
	}
</style>
