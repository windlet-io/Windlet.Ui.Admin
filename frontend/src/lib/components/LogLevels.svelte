<script lang="ts">
	import type { LogCount } from '#lib/apiTypes.js';
	import { formatNumber } from '#lib/format.js';
	import { errorArc, errorShareLabel } from '#lib/logFilter.js';

	let { lines, errors, levels }: { lines: number; errors: number; levels: LogCount[] } = $props();

	const RADIUS = 42;
	const LENGTH = 2 * Math.PI * RADIUS;

	const arc = $derived(errorArc(lines, errors, LENGTH));
	const label = $derived(errorShareLabel(lines, errors));
</script>

<section class="levels">
	<h2 class="section-title">Levels</h2>
	<div class="body">
		<svg viewBox="0 0 100 100" width="104" height="104" role="img" aria-label="{label} of the lines are errors">
			<circle class="ring" cx="50" cy="50" r={RADIUS} fill="none" stroke-width="12" />
			{#if arc > 0}
				<circle class="arc" cx="50" cy="50" r={RADIUS} fill="none" stroke-width="12" stroke-dasharray="{arc} {LENGTH - arc}" transform="rotate(-90 50 50)" />
			{/if}
			<text class="figure" x="50" y="52" text-anchor="middle" font-size="16">{label}</text>
			<text class="caption" x="50" y="64" text-anchor="middle" font-size="9">errors</text>
		</svg>
		<dl>
			{#each levels as level (level.name)}
				<div>
					<dt><span class="key" class:info={level.name === 'Information'} class:error={level.name === 'Error' || level.name === 'Critical'}></span>{level.name}</dt>
					<dd class="num">{formatNumber(level.count, 0)}</dd>
				</div>
			{/each}
		</dl>
	</div>
</section>

<style>
	.levels {
		flex: 0 0 auto;
		min-width: 0;
	}

	.body {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	svg {
		flex-shrink: 0;
	}

	.ring {
		stroke: var(--viz-cat-1);
	}

	.arc {
		stroke: var(--color-danger);
	}

	.figure {
		fill: var(--color-text-hi);
		font-weight: 600;
	}

	.caption {
		fill: var(--color-text-med);
	}

	dl {
		flex: 1 1 auto;
		min-width: 0;
		margin: 0;
	}

	dl div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 4px 0;
		border-bottom: 1px solid var(--color-border);
		font-size: 0.875rem;
	}

	dt {
		display: flex;
		align-items: center;
		gap: 6px;
		color: var(--color-text-hi);
	}

	dd {
		margin: 0;
		color: var(--color-text-med);
	}

	.key {
		flex-shrink: 0;
		width: 10px;
		height: 10px;
		border-radius: 2px;
		background: var(--color-warning);
	}

	.key.info {
		background: var(--viz-cat-1);
	}

	.key.error {
		background: var(--color-danger);
	}
</style>
