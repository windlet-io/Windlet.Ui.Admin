<script lang="ts">
	import type { Device } from '#lib/apiTypes.js';
	import { formatBytes } from '#lib/format.js';
	import { cardMemoryBytes, groupDevices, profileOf } from '#lib/fleetView.js';

	let { devices }: { devices: Device[] } = $props();

	const cards = $derived(groupDevices(devices).filter((c) => c.kind !== 'host'));
</script>

{#if cards.length === 0}
	<span class="muted">none reported</span>
{:else}
	<ul class="cards">
		{#each cards as card (card.key)}
			<li>
				<span class="name">{card.name}</span>
				<span class="muted"> · {formatBytes(cardMemoryBytes(card))}</span>
				{#if card.kind === 'mig'}
					<span class="chip neutral">MIG</span>
					<span class="muted instances">{card.devices.length} {card.devices.length === 1 ? 'instance' : 'instances'}: {card.devices.map(profileOf).join(', ')}</span>
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.cards {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.name {
		font-weight: 600;
	}

	.instances {
		display: block;
		font-size: 0.74rem;
		white-space: normal;
	}
</style>
