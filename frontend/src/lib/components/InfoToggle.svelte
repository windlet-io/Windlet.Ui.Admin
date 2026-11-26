<script lang="ts">
	interface Props {
		shown: boolean;
		controls: string;
		label: string;
		ontoggle: () => void;
	}

	let { shown, controls, label, ontoggle }: Props = $props();
</script>

<button type="button" class="info" class:on={shown} aria-expanded={shown} aria-controls={controls} aria-label={label} onclick={ontoggle}>
	<svg viewBox="0 0 16 16" aria-hidden="true">
		<circle cx="8" cy="8" r="6.75" />
		<line x1="8" y1="7.25" x2="8" y2="11.5" />
		<circle class="dot" cx="8" cy="4.75" r="0.6" />
	</svg>
</button>

<style>
	.info {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		justify-content: center;
		width: 22px;
		height: 22px;
		padding: 0;
		border: 0;
		border-radius: 999px;
		background: transparent;
		color: var(--color-text-lo);
		cursor: pointer;
	}

	.info:hover,
	.info.on {
		color: var(--color-text-hi);
		background: var(--color-surface-hover);
	}

	.info:focus-visible {
		outline: 2px solid var(--color-success);
		outline-offset: 1px;
	}

	.info svg {
		width: 15px;
		height: 15px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.4;
		stroke-linecap: round;
	}

	.info .dot {
		fill: currentColor;
	}
</style>
