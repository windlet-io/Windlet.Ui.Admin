<script lang="ts">
	import type { LogLine } from '#lib/apiTypes.js';
	import { lineKey, lineTime } from '#lib/logFilter.js';

	interface Props {
		lines: LogLine[];
		hasMore: boolean;
		loadingMore: boolean;
		open: string | null;
		ontoggle: (id: string) => void;
		onmore: () => void;
		onfollow: (correlationId: string) => void;
	}

	let { lines, hasMore, loadingMore, open, ontoggle, onmore, onfollow }: Props = $props();
</script>

<section class="lines">
	<h2 class="section-title">Lines</h2>
	{#if lines.length === 0}
		<p class="muted none">No lines match.</p>
	{:else}
		<div class="head" aria-hidden="true">
			<span>Time</span><span>Service</span><span>Level</span><span>Correlation id</span><span>Message</span><span>Error</span><span>Logger</span>
		</div>
		<ul>
			{#each lines as line, i (lineKey(line, i))}
				{@const id = lineKey(line, i)}
				<li class:error={line.level === 'Error' || line.level === 'Critical'} class:warning={line.level === 'Warning'}>
					<button type="button" class="row" aria-expanded={open === id} onclick={() => ontoggle(id)}>
						<span class="time num">{lineTime(line.at)}</span>
						<span class="service">{line.service}</span>
						<span class="level">{line.level}</span>
						<span class="correlation mono">{line.correlationId ?? ''}</span>
						<span class="message">{line.message}</span>
						<span class="error-type">{line.errorType ?? ''}</span>
						<span class="logger">{line.logger ?? ''}</span>
					</button>
					{#if open === id}
						<div class="detail">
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
								{#if line.logger}<div><dt>Logger</dt><dd>{line.logger}</dd></div>{/if}
								{#if line.pod}<div><dt>Pod</dt><dd>{line.pod}</dd></div>{/if}
								{#if line.node}<div><dt>Node</dt><dd>{line.node}</dd></div>{/if}
								{#if line.image}<div><dt>Image</dt><dd>{line.image}</dd></div>{/if}
							</dl>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if hasMore}
			<button type="button" class="btn-secondary more" disabled={loadingMore} onclick={onmore}>{loadingMore ? 'Reading…' : 'Older lines'}</button>
		{/if}
	{/if}
</section>

<style>
	.lines {
		min-width: 0;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	li {
		border-bottom: 1px solid var(--color-border);
	}

	.head {
		display: none;
	}

	.row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'time service level'
			'message message message';
		gap: 2px 8px;
		width: 100%;
		padding: 8px 0;
		color: var(--color-text-hi);
		font-size: 0.8rem;
		text-align: left;
	}

	.row:hover {
		background: var(--color-row-hover-bg);
	}

	.time {
		grid-area: time;
		color: var(--color-text-med);
		white-space: nowrap;
	}

	.service {
		grid-area: service;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.level {
		grid-area: level;
		color: var(--color-text-med);
	}

	li.error .level {
		color: var(--color-danger);
		font-weight: 600;
	}

	li.warning .level {
		color: var(--color-warning);
		font-weight: 600;
	}

	.message {
		grid-area: message;
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.correlation,
	.error-type,
	.logger {
		display: none;
	}

	.detail {
		padding: 0 0 12px;
		color: var(--color-text-hi);
		font-size: 0.8rem;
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

	@media (min-width: 1100px) {
		.head,
		.row {
			display: grid;
			grid-template-columns: 9.5rem 8rem 5.5rem 10rem minmax(0, 1fr) 9rem 11rem;
			grid-template-areas: none;
			gap: 8px;
		}

		.head {
			padding-bottom: 6px;
			border-bottom: 1px solid var(--color-border);
			color: var(--color-text-lo);
			font-size: 0.68rem;
			font-weight: 600;
			letter-spacing: 0.05em;
			text-transform: uppercase;
		}

		.time,
		.service,
		.level,
		.message {
			grid-area: auto;
		}

		.message {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}

		.correlation,
		.error-type,
		.logger {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
	}
</style>
