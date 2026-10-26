<script lang="ts">
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';

	let { title = 'Sign in', body = '', returnTo = '' }: { title?: string; body?: string; returnTo?: string } = $props();
</script>

<div class="signin-required" role="note">
	<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="icon" aria-hidden="true">
		<rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
	</svg>
	<h2 class="title">{title}</h2>
	{#if body}<p class="body">{body}</p>{/if}
	<div class="actions">
		<button class="btn-primary" type="button" onclick={() => openAuthDrawer(returnTo)}>Sign in</button>
	</div>
</div>

<style>
	.signin-required {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 10px;
		padding: 32px 4px 8px;
		max-width: 420px;
		margin: 0 auto;
	}

	.icon {
		width: 22px;
		height: 22px;
		color: var(--color-text-xlo);
	}

	.title {
		margin: 0;
		font-size: 1rem;
		font-weight: 600;
		color: var(--color-text-hi);
	}

	.body {
		margin: 0;
		font-size: 0.85rem;
		line-height: 1.5;
		color: var(--color-text-med);
	}

	.actions {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
		margin-top: 6px;
	}
</style>
