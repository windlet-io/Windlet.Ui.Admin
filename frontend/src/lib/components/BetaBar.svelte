<div class="beta-bar">BETA</div>

<style>
	:global(:root:has(.beta-bar)) {
		--beta-bar-height: calc(22px + env(safe-area-inset-bottom));
	}

	:global(body) {
		box-sizing: border-box;
		padding-bottom: var(--beta-bar-height, 0px);
	}

	.beta-bar {
		position: fixed;
		bottom: 0;
		left: 0;
		right: 0;
		z-index: 900;
		height: var(--beta-bar-height);
		padding-bottom: env(safe-area-inset-bottom);
		line-height: 22px;
		background: var(--color-accent);
		color: var(--color-accent-contrast);
		text-align: center;
		font-size: 0.7rem;
		font-weight: 700;
		letter-spacing: 0.15em;
		pointer-events: none;
		box-sizing: border-box;
	}
</style>
