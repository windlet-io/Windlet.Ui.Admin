<script lang="ts">
	import { page } from '$app/state';
	import { userMenuLinks } from '#lib/navItems.js';
	import { openAuthDrawer } from '#lib/state/authDrawer.svelte.js';
	import { session } from '#lib/state/session.svelte.js';

	let open = $state(false);

	const links = $derived(userMenuLinks(session.state));
	const isAnonymous = $derived(session.state === 'anonymous');
	const initial = $derived((session.user?.email || (session.user?.authenticated ? 'W' : '?')).charAt(0).toUpperCase());
	const name = $derived(session.user?.email || (session.mockMode ? 'Mock admin' : 'Signed in'));

	function close() {
		open = false;
	}
</script>

<svelte:window
	onclick={(e) => {
		if (open && !(e.target as Element).closest('.user-menu')) close();
	}}
	onkeydown={(e) => {
		if (e.key === 'Escape') close();
	}}
/>

<div class="user-menu">
	<button type="button" class="avatar" onclick={() => (open = !open)} aria-label="Open user menu" aria-expanded={open} aria-haspopup="true">
		{initial}
	</button>

	{#if open}
		<div class="dropdown" role="menu">
			<div class="who">
				{#if isAnonymous}
					<p class="name">Guest</p>
					<p class="hint">Not signed in</p>
				{:else}
					<p class="name">{name}</p>
					{#if session.user?.subject}<p class="hint mono">{session.user.subject}</p>{/if}
				{/if}
			</div>
			<div class="divider"></div>
			{#if isAnonymous}
				<button type="button" class="item accent" role="menuitem" onclick={() => { close(); openAuthDrawer(`${page.url.pathname}${page.url.search}`); }}>Sign in</button>
			{:else if session.user}
				{#each links as link (link.href)}
					<a class="item" role="menuitem" href={link.href} onclick={close}>{link.label}</a>
				{/each}
				<a class="item danger" role="menuitem" href="/logout" data-sveltekit-reload onclick={close}>Log out</a>
			{/if}
		</div>
	{/if}
</div>

<style>
	.user-menu {
		position: relative;
		flex-shrink: 0;
	}

	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--color-row-active-bg);
		border: 1px solid var(--color-row-active-border);
		color: var(--color-accent);
		font-weight: 700;
		font-size: 0.85rem;
	}

	.dropdown {
		position: absolute;
		top: calc(100% + 8px);
		right: 0;
		min-width: 220px;
		max-width: calc(100vw - 24px);
		background: var(--color-modal-bg);
		border: 1px solid var(--color-modal-border);
		border-radius: var(--radius-card);
		box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
		z-index: 1200;
		overflow: hidden;
	}

	.who {
		padding: 12px 14px;
	}

	.name {
		margin: 0;
		font-size: 13px;
		color: var(--color-text-secondary);
		overflow-wrap: anywhere;
	}

	.hint {
		margin: 2px 0 0;
		font-size: 11px;
		color: var(--color-text-muted);
		overflow-wrap: anywhere;
	}

	.divider {
		height: 1px;
		background: var(--color-border);
	}

	.item {
		display: block;
		width: 100%;
		box-sizing: border-box;
		padding: 10px 14px;
		font-size: 13px;
		text-align: left;
		color: var(--color-text-secondary);
	}

	.item:hover {
		background: var(--color-surface-hover);
		color: var(--color-text-primary);
	}

	.item.accent {
		color: var(--color-accent);
		font-weight: 600;
	}

	.item.danger {
		color: var(--color-danger);
	}
</style>
