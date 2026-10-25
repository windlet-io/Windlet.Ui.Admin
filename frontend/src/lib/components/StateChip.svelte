<script lang="ts">
	import type { NodeState } from '#lib/apiTypes.js';
	import { NODE_STATE_LABEL, NODE_STATE_TONE } from '#lib/fleetView.js';

	let { state }: { state: NodeState } = $props();

	const tone = $derived(NODE_STATE_TONE[state]);
</script>

<span class="status-line {tone}"><span class="status-dot {tone}" class:live={state === 'up'}></span>{NODE_STATE_LABEL[state]}</span>
