<script lang="ts">
	import type { LogCount } from '#lib/apiTypes.js';
	import { formatNumber } from '#lib/format.js';
	import { compactCount, dropService, leaveOutService, onlyService, serviceChips, serviceCloud, wordRem, type LogFilterState } from '#lib/logFilter.js';

	interface Props {
		services: LogCount[];
		filter: LogFilterState;
		onchange: (next: LogFilterState) => void;
	}

	let { services, filter, onchange }: Props = $props();

	const largest = $derived(Math.max(1, ...services.map((s) => s.count)));
	const cloud = $derived(serviceCloud(services));
	const chips = $derived(serviceChips(filter));
</script>

<section class="services panel">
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
			{#each cloud as service (service.name)}
				<li class:only={filter.service.includes(service.name)} class:left-out={filter.excludeService.includes(service.name)}>
					<button type="button" class="name" style:font-size="{wordRem(service.count, largest)}rem" title="{formatNumber(service.count, 0)} lines: only this service" onclick={() => onchange(onlyService(filter, service.name))}>{service.name}</button>
					<span class="count num">{compactCount(service.count)}</span>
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
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: baseline;
		gap: 2px 12px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: inline-flex;
		align-items: baseline;
		gap: 3px;
		min-width: 0;
	}

	li.left-out {
		opacity: 0.5;
	}

	li.left-out .name {
		text-decoration: line-through;
	}

	li.only .name {
		color: var(--color-accent);
	}

	.name {
		padding: 0;
		color: var(--color-text-hi);
		line-height: 1.5;
		overflow-wrap: anywhere;
		text-align: left;
	}

	.name:hover {
		color: var(--color-accent);
	}

	.count {
		color: var(--color-text-med);
		font-size: 0.7rem;
	}

	.hide {
		min-width: 24px;
		min-height: 24px;
		padding: 0;
		color: var(--color-text-med);
		font-size: 0.8rem;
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

	@media (min-width: 900px) {
		.services {
			flex: 0 1 420px;
		}
	}

	@media (hover: hover) {
		.hide {
			opacity: 0;
		}

		li:hover .hide,
		.hide:focus-visible {
			opacity: 1;
		}
	}
</style>
