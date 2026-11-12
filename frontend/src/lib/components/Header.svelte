<script lang="ts">
	import { BRAND } from '#lib/config.js';
	import { VISITORS_HREF, type Crumb } from '#lib/navItems.js';
	import { session } from '#lib/state/session.svelte.js';
	import { theme, toggleTheme } from '#lib/state/theme.svelte.js';
	import PrimaryNav from './PrimaryNav.svelte';
	import UserMenu from './UserMenu.svelte';

	interface Props {
		title?: string;
		subtitle?: string;
		breadcrumb?: Crumb[];
		titleAs?: 'h1' | 'p';
	}

	let { title = BRAND, subtitle = '', breadcrumb = [], titleAs = 'h1' }: Props = $props();

	const home = $derived(session.state === 'authenticated' ? VISITORS_HREF : '/');
</script>

<header class="header">
	<div class="header-content">
		<div class="zone-left">
			<a class="logo" href={home} aria-label="{BRAND} home">
				<img src="/assets/logo.svg" alt="" width="28" height="28" />
			</a>
			<div class="title-block">
				<svelte:element this={titleAs} class="title">{title}</svelte:element>
				{#if breadcrumb.length > 1}
					<nav class="breadcrumb" aria-label="Breadcrumb">
						{#each breadcrumb as crumb, i (crumb.href)}
							{#if i > 0}<span class="sep" aria-hidden="true">/</span>{/if}
							{#if i < breadcrumb.length - 1}
								<a href={crumb.href}>{crumb.label}</a>
							{:else}
								<span class="current" aria-current="page">{crumb.label}</span>
							{/if}
						{/each}
					</nav>
				{:else if subtitle}
					<div class="subtitle">{subtitle}</div>
				{/if}
			</div>
		</div>

		{#if session.state === 'authenticated'}
			<PrimaryNav />
		{/if}

		<div class="zone-right">
			{#if session.mockMode}
				<span class="chip warning" title="MOCK_MODE: fixtures and a scripted live run, no backend">Mock</span>
			{/if}
			<button
				type="button"
				class="icon-round"
				title={theme.current === 'dark' ? 'Switch to light' : 'Switch to dark'}
				aria-label={theme.current === 'dark' ? 'Switch to light' : 'Switch to dark'}
				onclick={toggleTheme}
			>
				{#if theme.current === 'dark'}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
						<circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
					</svg>
				{:else}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true">
						<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
					</svg>
				{/if}
			</button>
			<UserMenu />
		</div>
	</div>
</header>

<style>
	.header {
		background: var(--color-bg-secondary);
		border-bottom: 1px solid var(--color-border);
		padding: 0 12px;
		height: 54px;
		flex-shrink: 0;
		box-sizing: border-box;
	}

	.header-content {
		display: flex;
		align-items: center;
		gap: 10px;
		height: 100%;
	}

	.zone-left {
		display: flex;
		align-items: center;
		gap: 10px;
		flex: 1;
		min-width: 0;
	}

	.logo {
		display: flex;
		flex-shrink: 0;
	}

	.title-block {
		min-width: 0;
		border-left: 1px solid var(--color-border);
		padding-left: 10px;
	}

	.title {
		margin: 0;
		font-size: 15px;
		font-weight: 600;
		color: var(--color-text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.subtitle,
	.breadcrumb {
		font-size: 12px;
		color: var(--color-text-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.breadcrumb {
		display: flex;
		gap: 6px;
		min-width: 0;
	}

	.breadcrumb a {
		color: var(--color-text-muted);
	}

	.breadcrumb a:hover {
		color: var(--color-text-secondary);
	}

	.breadcrumb .current {
		color: var(--color-text-secondary);
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.sep {
		flex-shrink: 0;
	}

	.zone-right {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-shrink: 0;
	}

	.icon-round {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 32px;
		height: 32px;
		border-radius: 50%;
		border: 1px solid var(--color-btn-ghost-border);
		color: var(--color-btn-ghost-text);
		background: var(--color-btn-ghost-bg);
	}

	.icon-round:hover {
		background: var(--color-btn-ghost-bg-hover);
		color: var(--color-btn-ghost-text-hover);
	}

	.icon-round svg {
		width: 16px;
		height: 16px;
	}

	@media (min-width: 641px) {
		.header {
			padding: 0 20px;
			height: 58px;
		}

		.title {
			font-size: 16px;
		}
	}

	@media (min-width: 768px) {
		.header-content {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
			gap: 16px;
		}

		.zone-right {
			justify-self: end;
		}
	}
</style>
