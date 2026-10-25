<script lang="ts">
	import type { FleetOwner } from '#lib/apiTypes.js';
	import { ownerAccount, ownerLabel } from '#lib/fleetView.js';

	let { owner }: { owner: FleetOwner } = $props();

	const account = $derived(ownerAccount(owner));
</script>

<span class="owner">
	<span class="chip" class:neutral={owner.kind === 'hosted'}>{ownerLabel(owner)}</span>
	{#if account}<span class="mono account">{account}</span>{/if}
</span>

<style>
	.owner {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}

	.account {
		font-size: 0.78rem;
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}
</style>
