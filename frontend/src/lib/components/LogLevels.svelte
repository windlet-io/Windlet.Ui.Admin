<script lang="ts">
	import type { LogCount } from '#lib/apiTypes.js';
	import { formatNumber } from '#lib/format.js';
	import { compactCount, errorArc, errorShareLabel, levelRows, type LogLevel } from '#lib/logFilter.js';

	interface Props {
		lines: number;
		errors: number;
		levels: LogCount[];
		selected: LogLevel;
		onchange: (level: LogLevel) => void;
	}

	let { lines, errors, levels, selected, onchange }: Props = $props();

	const RADIUS = 42;
	const LENGTH = 2 * Math.PI * RADIUS;

	const arc = $derived(errorArc(lines, errors, LENGTH));
	const label = $derived(selected ? compactCount(lines) : errorShareLabel(lines, errors));
	const rows = $derived(levelRows(levels, selected));
</script>

<section class="levels panel">
	<h2 class="section-title">Levels</h2>
	<div class="body">
		<svg viewBox="0 0 100 100" width="104" height="104" role="img" aria-label={selected ? `${formatNumber(lines, 0)} ${selected} lines` : `${label} of the lines are errors`}>
			<circle class="ring" cx="50" cy="50" r={RADIUS} fill="none" stroke-width="12" />
			{#if arc > 0}
				<circle class="arc" cx="50" cy="50" r={RADIUS} fill="none" stroke-width="12" stroke-dasharray="{arc} {LENGTH - arc}" transform="rotate(-90 50 50)" />
			{/if}
			<text class="figure" x="50" y="52" text-anchor="middle" font-size="16">{label}</text>
			<text class="caption" x="50" y="64" text-anchor="middle" font-size="9">{selected ? 'lines' : 'errors'}</text>
		</svg>
		<ul>
			{#each rows as row (row.name)}
				<li>
					<button type="button" class:chosen={row.chosen} disabled={row.target === ''} aria-pressed={row.chosen} title={row.chosen ? 'Show every level' : `Only ${row.name} lines`} onclick={() => onchange(row.chosen ? '' : row.target)}>
						<span class="name"><span class="key" class:info={row.name === 'Information'} class:error={row.name === 'Error' || row.name === 'Critical'}></span>{row.name}</span>
						<span class="count num">{row.count === null ? '–' : formatNumber(row.count, 0)}</span>
					</button>
				</li>
			{/each}
		</ul>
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

	ul {
		flex: 1 1 auto;
		min-width: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		border-bottom: 1px solid var(--color-border);
	}

	button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		width: 100%;
		min-height: 32px;
		padding: 4px 0;
		color: var(--color-text-hi);
		font-size: 0.875rem;
	}

	button:disabled {
		cursor: default;
	}

	button:not(:disabled):hover .name,
	button.chosen .name {
		color: var(--color-accent);
	}

	.name {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.count {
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
