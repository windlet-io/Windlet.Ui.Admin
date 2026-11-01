<script lang="ts">
	import type { LogCount } from '#lib/apiTypes.js';
	import { formatNumber } from '#lib/format.js';
	import { dropService, leaveOutService, onlyService, serviceChips, type LogFilterState } from '#lib/logFilter.js';

	interface Props {
		services: LogCount[];
		filter: LogFilterState;
		onchange: (next: LogFilterState) => void;
	}

	let { services, filter, onchange }: Props = $props();

	const largest = $derived(Math.max(1, ...services.map((s) => s.count)));
	const chips = $derived(serviceChips(filter));
</script>

<section class="services">
	<h2 class="section-title">Services</h2>
	{#if chips.length > 0}
		<div class="chips">
			{#each chips as chip (chip.name)}
				<button type="button" class="filter-chip" class:out={chip.out} title="Clear this filter" onclick={() => onchange(dropService(filter, chip.name))}>
					{chip.out ? 'NOT ' : ''}{chip.name} ✕
				</button>
			{/each}
		</div>
	{/if}
	{#if services.length === 0}
		<p class="muted none">No lines in this window.</p>
	{:else}
		<ul>
			{#each services as service (service.name)}
				<li class:left-out={filter.excludeService.includes(service.name)}>
					<button type="button" class="name" title="Only this service" onclick={() => onchange(onlyService(filter, service.name))}>{service.name}</button>
					<span class="bar" aria-hidden="true"><span style:width="{(service.count / largest) * 100}%"></span></span>
					<span class="count num">{formatNumber(service.count, 0)}</span>
					<button type="button" class="hide" title="Leave this service out" aria-label="Leave {service.name} out" onclick={() => onchange(leaveOutService(filter, service.name))}>⊘</button>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.services {
		flex: 1 1 auto;
		min-width: 0;
	}

	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 72px 3.5rem 32px;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		border-bottom: 1px solid var(--color-border);
	}

	li.left-out {
		opacity: 0.5;
	}

	.name {
		min-height: 36px;
		padding: 0;
		overflow: hidden;
		color: var(--color-text-hi);
		font-size: 0.875rem;
		text-align: left;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.name:hover {
		color: var(--color-accent);
	}

	.bar {
		height: 6px;
		overflow: hidden;
		border-radius: 3px;
		background: var(--color-surface-subtle);
	}

	.bar span {
		display: block;
		height: 100%;
		background: var(--viz-cat-1);
	}

	.count {
		color: var(--color-text-med);
		font-size: 0.8rem;
		text-align: right;
	}

	.hide {
		min-height: 36px;
		padding: 0;
		color: var(--color-text-med);
	}

	.hide:hover {
		color: var(--color-danger);
	}

	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-bottom: 8px;
	}

	.filter-chip {
		padding: 4px 10px;
		border: 1px solid var(--color-row-active-border);
		border-radius: 999px;
		color: var(--color-text-hi);
		font-size: 0.8rem;
	}

	.filter-chip.out {
		border-color: var(--color-danger);
	}

	.none {
		margin: 0;
		font-size: 0.875rem;
	}

	@media (min-width: 768px) {
		li {
			grid-template-columns: minmax(0, 1fr) 160px 72px 32px;
		}
	}
</style>
