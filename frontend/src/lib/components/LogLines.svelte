<script lang="ts">
	import type { LogLine } from '#lib/apiTypes.js';
	import { lineKey, lineTime, type LogColumn, type LogOrder } from '#lib/logFilter.js';

	interface Props {
		lines: LogLine[];
		sort: LogColumn;
		order: LogOrder;
		onsort: (column: LogColumn) => void;
		hasMore: boolean;
		loadingMore: boolean;
		open: string | null;
		ontoggle: (id: string) => void;
		onmore: () => void;
		onfollow: (correlationId: string) => void;
	}

	let { lines, sort, order, onsort, hasMore, loadingMore, open, ontoggle, onmore, onfollow }: Props = $props();

	const COLUMNS: { id: LogColumn | null; label: string; style: string; far?: boolean }[] = [
		{ id: 'at', label: 'Time', style: 'time' },
		{ id: 'service', label: 'Service', style: 'service' },
		{ id: 'level', label: 'Level', style: 'level' },
		{ id: 'correlationId', label: 'Correlation id', style: 'correlation', far: true },
		{ id: null, label: 'Message', style: 'message' },
		{ id: 'errorType', label: 'Error', style: 'error-type', far: true },
		{ id: 'logger', label: 'Logger', style: 'logger', far: true }
	];

	function ariaSort(column: LogColumn): 'ascending' | 'descending' | 'none' {
		return sort !== column ? 'none' : order === 'asc' ? 'ascending' : 'descending';
	}
</script>

<section class="lines">
	<h2 class="section-title">Lines</h2>
	{#if lines.length === 0}
		<p class="muted none">No lines match.</p>
	{:else}
		<div class="phone-order">
			<label>
				<span>Order by</span>
				<select value={sort} onchange={(e) => onsort(e.currentTarget.value as LogColumn)}>
					{#each COLUMNS as column (column.label)}
						{#if column.id}<option value={column.id}>{column.label}</option>{/if}
					{/each}
				</select>
			</label>
			<button type="button" class="btn-secondary turn" onclick={() => onsort(sort)}>{order === 'asc' ? '▲ Ascending' : '▼ Descending'}</button>
		</div>
		<div class="table-scroll">
			<table class="data-table">
				<thead>
					<tr>
						{#each COLUMNS as column (column.label)}
							<th class={column.style} class:far={column.far} aria-sort={column.id ? ariaSort(column.id) : undefined}>
								{#if column.id}
									{@const id = column.id}
									<button type="button" class="sort" class:active={sort === id} onclick={() => onsort(id)}>
										{column.label}<span class="arrow" aria-hidden="true">{sort === id ? (order === 'asc' ? '▲' : '▼') : '↕'}</span>
									</button>
								{:else}
									{column.label}
								{/if}
							</th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each lines as line, i (lineKey(line, i))}
						{@const id = lineKey(line, i)}
						<tr class="line" class:error={line.level === 'Error' || line.level === 'Critical'} class:warning={line.level === 'Warning'}>
							<td class="time num" data-label="Time"><button type="button" class="open" aria-expanded={open === id} onclick={() => ontoggle(id)}>{lineTime(line.at)}</button></td>
							<td class="service" data-label="Service" title={line.service}>{line.service}</td>
							<td class="level" data-label="Level">{line.level}</td>
							<td class="correlation far mono" title={line.correlationId ?? ''}>{line.correlationId ?? ''}</td>
							<td class="message wide" data-label="Message"><button type="button" class="open whole" tabindex="-1" aria-expanded={open === id} onclick={() => ontoggle(id)}>{line.message}</button></td>
							<td class="error-type far" title={line.errorType ?? ''}>{line.errorType ?? ''}</td>
							<td class="logger far" title={line.logger ?? ''}>{line.logger ?? ''}</td>
						</tr>
						{#if open === id}
							<tr class="detail">
								<td class="wide" colspan={COLUMNS.length}>
									<p class="full">{line.message}</p>
									{#if line.errorMessage}<p class="full">{line.errorType}: {line.errorMessage}</p>{/if}
									{#if line.stackTrace}<pre>{line.stackTrace}</pre>{/if}
									<dl>
										{#if line.correlationId}
											{@const correlationId = line.correlationId}
											<div>
												<dt>Correlation id</dt>
												<dd><button type="button" class="link mono" title="Follow this id" onclick={() => onfollow(correlationId)}>{correlationId}</button></dd>
											</div>
										{/if}
										{#if line.commandType}<div><dt>Command</dt><dd>{line.commandType}</dd></div>{/if}
										{#if line.errorType}<div><dt>Error</dt><dd>{line.errorType}</dd></div>{/if}
										{#if line.logger}<div><dt>Logger</dt><dd>{line.logger}</dd></div>{/if}
										{#if line.pod}<div><dt>Pod</dt><dd>{line.pod}</dd></div>{/if}
										{#if line.node}<div><dt>Node</dt><dd>{line.node}</dd></div>{/if}
										{#if line.image}<div><dt>Image</dt><dd>{line.image}</dd></div>{/if}
									</dl>
								</td>
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
		{#if hasMore}
			<button type="button" class="btn-secondary more" disabled={loadingMore} onclick={onmore}>{loadingMore ? 'Reading…' : sort === 'at' && order === 'desc' ? 'Older lines' : 'More lines'}</button>
		{/if}
	{/if}
</section>

<style>
	.lines {
		min-width: 0;
	}

	.phone-order {
		display: flex;
		align-items: flex-end;
		gap: 8px;
		margin-bottom: 8px;
	}

	.phone-order label {
		display: grid;
		flex: 1 1 auto;
		gap: 2px;
		min-width: 0;
		color: var(--color-text-med);
		font-size: 0.75rem;
	}

	.turn {
		flex-shrink: 0;
		min-height: 36px;
		white-space: nowrap;
	}

	.far {
		display: none;
	}

	.open {
		padding: 0;
		color: var(--color-text-med);
		font: inherit;
		text-align: left;
	}

	.whole {
		display: block;
		width: 100%;
		overflow: hidden;
		color: inherit;
		text-overflow: ellipsis;
		white-space: inherit;
	}

	.service,
	.message {
		color: var(--color-text-hi);
	}

	.level {
		color: var(--color-text-med);
	}

	.line.error .level {
		color: var(--color-danger);
		font-weight: 600;
	}

	.line.warning .level {
		color: var(--color-warning);
	}

	.detail td {
		color: var(--color-text-hi);
		font-size: 0.8rem;
		white-space: normal;
	}

	.full {
		margin: 0 0 8px;
		overflow-wrap: anywhere;
		white-space: pre-wrap;
	}

	pre {
		margin: 0 0 8px;
		padding: 8px;
		overflow-x: auto;
		border-radius: var(--radius-chip);
		background: var(--color-surface-subtle);
		font-family: var(--font-mono);
		font-size: 0.75rem;
	}

	dl {
		margin: 0;
	}

	dl div {
		display: flex;
		gap: 8px;
		padding: 2px 0;
	}

	dt {
		flex: 0 0 7rem;
		color: var(--color-text-med);
	}

	dd {
		min-width: 0;
		margin: 0;
		overflow-wrap: anywhere;
	}

	.link {
		padding: 0;
		color: var(--color-accent);
		font-size: inherit;
		overflow-wrap: anywhere;
		text-align: left;
	}

	.link:hover {
		color: var(--color-accent-hover);
		text-decoration: underline;
	}

	.more {
		margin-top: 12px;
	}

	.none {
		margin: 0;
		font-size: 0.875rem;
	}

	.sort {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		letter-spacing: inherit;
		text-transform: inherit;
		cursor: pointer;
	}

	.sort:hover,
	.sort.active {
		color: var(--color-text-hi);
	}

	.sort:focus-visible {
		outline: 2px solid var(--color-accent);
		outline-offset: 2px;
		border-radius: 2px;
	}

	.arrow {
		font-size: 0.6rem;
		opacity: 0.5;
	}

	.sort.active .arrow {
		color: var(--color-accent);
		opacity: 1;
	}

	@media (min-width: 641px) {
		.phone-order {
			display: none;
		}

		table {
			table-layout: fixed;
		}

		td {
			overflow: hidden;
			text-overflow: ellipsis;
		}

		th.time {
			width: 11rem;
		}

		th.service {
			width: 8rem;
		}

		th.level {
			width: 7rem;
		}

		th.correlation {
			width: 10rem;
		}

		th.error-type {
			width: 9rem;
		}

		th.logger {
			width: 11rem;
		}
	}

	@media (min-width: 1100px) {
		th.far,
		td.far {
			display: table-cell;
		}
	}
</style>
