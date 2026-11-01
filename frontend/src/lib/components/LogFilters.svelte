<script lang="ts">
	import { LOG_CORRELATION_MAX, LOG_LEVELS, LOG_TEXT_MAX, RANGES, type LogFilterState, type LogLevel } from '#lib/logFilter.js';

	interface Props {
		filter: LogFilterState;
		paused: boolean;
		held: boolean;
		onchange: (next: LogFilterState) => void;
		ontogglepause: () => void;
		onrefresh: () => void;
	}

	let { filter, paused, held, onchange, ontogglepause, onrefresh }: Props = $props();

	let text = $derived(filter.text);
	let correlationId = $derived(filter.correlationId);

	function commit(): void {
		if (text !== filter.text || correlationId !== filter.correlationId) onchange({ ...filter, text, correlationId });
	}
</script>

<div class="filters" role="search" aria-label="Filter the logs">
	<div class="row">
		<div class="group" role="group" aria-label="Time range">
			{#each RANGES as range (range.id)}
				<button type="button" class="btn-secondary small" class:active={filter.range === range.id} aria-pressed={filter.range === range.id} onclick={() => onchange({ ...filter, range: range.id })}>{range.label}</button>
			{/each}
		</div>
		<div class="group">
			<button type="button" class="btn-secondary small" aria-pressed={paused} onclick={ontogglepause}>{paused ? 'Resume' : 'Pause'}</button>
			<button type="button" class="btn-secondary small" onclick={onrefresh}>Refresh</button>
			<span class="pulse" aria-live="polite">{paused ? 'Paused' : held ? 'Lines held' : 'Every 10 s'}</span>
		</div>
	</div>

	{#if filter.range === 'custom'}
		<div class="row fields">
			<label class="field">
				<span class="field-label">From</span>
				<input type="datetime-local" value={filter.from} onchange={(e) => onchange({ ...filter, from: e.currentTarget.value })} />
			</label>
			<label class="field">
				<span class="field-label">To</span>
				<input type="datetime-local" value={filter.to} onchange={(e) => onchange({ ...filter, to: e.currentTarget.value })} />
			</label>
		</div>
	{/if}

	<div class="row fields">
		<label class="field">
			<span class="field-label">Level</span>
			<select value={filter.level} onchange={(e) => onchange({ ...filter, level: e.currentTarget.value as LogLevel })}>
				{#each LOG_LEVELS as level (level.value)}<option value={level.value}>{level.label}</option>{/each}
			</select>
		</label>
		<label class="field grow">
			<span class="field-label">Text</span>
			<input type="search" autocomplete="off" spellcheck="false" maxlength={LOG_TEXT_MAX} placeholder="Words in the message or the error" bind:value={text} onchange={commit} />
		</label>
		<label class="field grow">
			<span class="field-label">Correlation id</span>
			<input type="search" autocomplete="off" spellcheck="false" maxlength={LOG_CORRELATION_MAX} placeholder="a1b2c3d4-order" bind:value={correlationId} onchange={commit} />
		</label>
	</div>
</div>

<style>
	.filters {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	.row {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		justify-content: space-between;
		gap: 10px;
	}

	.group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.small {
		min-height: 36px;
		padding: 0 12px;
		font-size: 0.82rem;
	}

	.small.active {
		border-color: var(--color-row-active-border);
		background: var(--color-row-active-bg);
		color: var(--color-accent);
	}

	.pulse {
		font-size: 0.8rem;
		color: var(--color-text-lo);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 4px;
		flex: 1 1 100%;
		min-width: 0;
	}

	.field-label {
		font-size: 0.72rem;
		color: var(--color-text-muted);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	input,
	select {
		width: 100%;
		min-width: 0;
		min-height: 36px;
		box-sizing: border-box;
		padding: 6px 10px;
		border: 1px solid var(--color-input-border);
		border-radius: var(--radius-btn);
		background: var(--color-input-bg);
		color: var(--color-input-text);
		font: inherit;
		font-size: 16px;
	}

	@media (min-width: 768px) {
		.field {
			flex: 0 1 auto;
		}

		.field.grow {
			flex: 1 1 14rem;
		}

		input,
		select {
			font-size: 0.875rem;
		}
	}
</style>
