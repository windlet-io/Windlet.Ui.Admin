<script lang="ts">
	import type { JobOutcome, JobPhase } from '#lib/apiTypes.js';

	let { phase, outcome = null }: { phase: JobPhase; outcome?: JobOutcome | null } = $props();

	const LABEL: Record<JobPhase, string> = { queued: 'Placed', pulling: 'Pulling', running: 'Running', ended: 'Ended' };

	const tone = $derived(phase === 'running' ? 'success' : phase === 'ended' ? (outcome === 'finished' ? '' : 'danger') : 'warning');
	const text = $derived(phase === 'ended' && outcome ? outcome.charAt(0).toUpperCase() + outcome.slice(1) : LABEL[phase]);
</script>

<span class="phase status-line {tone}">
	<span class="status-dot {tone}" class:live={phase !== 'ended'} aria-hidden="true"></span>
	{text}
</span>
