<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import type { SiteAnalyticsAnswer } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import StatTile from '#lib/components/StatTile.svelte';
	import { BRAND } from '#lib/config.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, session } from '#lib/state/session.svelte.js';
	import { bars, categoryName, CONSENT_NOTE, filledDays, nowFrom, reportFor, share, sourceName, visitorsPath, windowOf, WINDOWS, type VisitorWindow } from '#lib/visitorsView.js';

	const CHART_W = 600;
	const CHART_H = 120;

	const res = new OwnResource<SiteAnalyticsAnswer>();
	onSessionReturn(connectLive);

	let days = $state<VisitorWindow>(windowOf(page.url.searchParams.get('days')));
	const report = $derived(reportFor(res.data, days));
	const daily = $derived(report ? filledDays(report.daily, report.from, report.to) : []);
	const drawn = $derived(bars(daily, CHART_W, CHART_H));
	const topViews = $derived(report?.top_pages[0]?.views ?? 0);
	const topCount = $derived(report?.top_events[0]?.count ?? 0);
	const topCountry = $derived(report?.countries[0]?.users ?? 0);
	const topCategory = $derived(Math.max(0, ...(report?.device_categories.map((d) => d.users) ?? [])));
	const topSource = $derived(report?.sources[0]?.users ?? 0);

	function read(): void {
		void res.load(visitorsPath(days));
	}

	function choose(next: VisitorWindow): void {
		if (next === days) return;
		days = next;
		void goto(visitorsPath(next), { shallow: true, replace: true });
		read();
	}

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		read();
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Visitors · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header title="Visitors" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<div class="page-grid">
			<div class="toolbar">
				<div class="windows" role="group" aria-label="Window">
					{#each WINDOWS as w (w)}
						<button type="button" class="window" aria-pressed={days === w} disabled={res.loading} onclick={() => choose(w)}>{w} days</button>
					{/each}
				</div>
				<button type="button" class="btn-secondary" onclick={read} disabled={res.loading}>Refresh</button>
			</div>

			<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={read} signInBody="The visitors are for the platform's admins." />

			{#if !res.loading && res.data && !res.data.configured}
				<ContentCard>
					<EmptyState title="Not set up yet" description="The Windlet API has no Google Analytics property and key, so it does not answer get-site-analytics. Once they are set, windlet.io's visitors show here." />
				</ContentCard>
			{:else if !res.loading && report}
				<div class="stat-grid">
					<StatTile label="Visitors now" value={String(report.realtime_users)} sub={nowFrom(report.realtime_countries)} live={report.realtime_users > 0} />
					<StatTile label="Visitors" value={String(report.active_users)} sub={`in ${report.days} days`} />
					<StatTile label="Page views" value={String(report.top_pages.reduce((sum, p) => sum + p.views, 0))} sub="on the top 10 pages" />
				</div>

				<ContentCard title="Visitors per day" subtitle={CONSENT_NOTE} info>
					{#if report.active_users === 0}
						<EmptyState title="Nobody counted yet" description="A visitor who accepts cookies on windlet.io shows here within a day; Visitors now shows them at once." />
					{:else}
						<svg class="chart" viewBox={`0 0 ${CHART_W} ${CHART_H}`} preserveAspectRatio="none" role="img" aria-label={`Visitors per day over ${report.days} days`}>
							{#each drawn as bar (bar.day.date)}
								<rect x={bar.x} y={CHART_H - bar.height} width={bar.width} height={bar.height} rx="1.5"><title>{bar.day.date}: {bar.day.users}</title></rect>
							{/each}
						</svg>
						<div class="axis"><span>{daily[0]?.date}</span><span>{daily[daily.length - 1]?.date}</span></div>
					{/if}
				</ContentCard>

				<div class="lists">
					<ContentCard title="Top pages" subtitle="Views, and the visitors who opened each" info>
						{#if report.top_pages.length === 0}
							<EmptyState title="No page viewed yet" description="Pages show here by their route once someone opens one." />
						{:else}
							<ol class="rows">
								{#each report.top_pages as row (row.path)}
									<li>
										<span class="bar" style={`width: ${share(row.views, topViews)}%`}></span>
										<span class="name" title={row.path}>{row.path}</span>
										<span class="num">{row.views}</span>
										<span class="num muted">{row.users}</span>
									</li>
								{/each}
							</ol>
						{/if}
					</ContentCard>
					<ContentCard title="Top events" subtitle="What the site sent Google, by name" info>
						{#if report.top_events.length === 0}
							<EmptyState title="No event yet" description="Page views and sign-ups show here once they are counted." />
						{:else}
							<ol class="rows">
								{#each report.top_events as row (row.name)}
									<li>
										<span class="bar" style={`width: ${share(row.count, topCount)}%`}></span>
										<span class="name" title={row.name}>{row.name}</span>
										<span class="num">{row.count}</span>
									</li>
								{/each}
							</ol>
						{/if}
					</ContentCard>
				</div>

				<div class="lists thirds">
					<ContentCard title="Countries" subtitle="Where visitors are, by country, never a city" info>
						{#if report.countries.length === 0}
							<EmptyState title="No country yet" description="Countries show here once Google has counted a day's visitors." />
						{:else}
							<ol class="rows">
								{#each report.countries as row (row.country)}
									<li>
										<span class="bar" style={`width: ${share(row.users, topCountry)}%`}></span>
										<span class="name plain" title={row.country}>{row.country}</span>
										<span class="num">{row.users}</span>
									</li>
								{/each}
							</ol>
						{/if}
					</ContentCard>
					<ContentCard title="Device categories" subtitle="Desktop, mobile or tablet" info>
						{#if report.device_categories.length === 0}
							<EmptyState title="No category yet" description="Desktop, mobile and tablet show here once Google has counted a day's visitors." />
						{:else}
							<ol class="rows">
								{#each report.device_categories as row (row.category)}
									<li>
										<span class="bar" style={`width: ${share(row.users, topCategory)}%`}></span>
										<span class="name plain">{categoryName(row.category)}</span>
										<span class="num">{row.users}</span>
									</li>
								{/each}
							</ol>
						{/if}
					</ContentCard>
					<ContentCard title="Sources" subtitle="How visitors came: the channel, and the site that sent them" info>
						{#if report.sources.length === 0}
							<EmptyState title="No source yet" description="Search, links from other sites, direct visits and ads show here once Google has counted a day's visitors." />
						{:else}
							<ol class="rows">
								{#each report.sources as row (`${row.channel} ${row.source}`)}
									<li>
										<span class="bar" style={`width: ${share(row.users, topSource)}%`}></span>
										<span class="name plain" title={sourceName(row)}>{sourceName(row)}</span>
										<span class="num">{row.users}</span>
									</li>
								{/each}
							</ol>
						{/if}
					</ContentCard>
				</div>
			{/if}
		</div>
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<style>
	.app {
		display: flex;
		flex-direction: column;
		height: calc(100dvh - var(--beta-bar-height, 0px));
		width: 100%;
		background: var(--color-canvas);
		overflow: hidden;
	}

	.content {
		flex: 1;
		padding: 12px;
		overflow-y: auto;
		box-sizing: border-box;
	}

	.page-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		max-width: 1040px;
		width: 100%;
		margin: 0 auto;
	}

	.toolbar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
	}

	.windows {
		display: inline-flex;
		border: 1px solid var(--color-border);
		border-radius: 8px;
		overflow: hidden;
	}

	.window {
		padding: 6px 12px;
		border: 0;
		background: transparent;
		color: var(--color-text-med);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
	}

	.window + .window {
		border-left: 1px solid var(--color-border);
	}

	.window[aria-pressed='true'] {
		background: var(--color-accent);
		color: var(--color-accent-contrast);
	}

	.chart {
		display: block;
		width: 100%;
		height: 140px;
		margin-top: 8px;
	}

	.chart rect {
		fill: var(--color-accent);
	}

	.axis {
		display: flex;
		justify-content: space-between;
		font-size: 0.74rem;
		color: var(--color-text-muted);
	}

	.lists {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
	}

	.rows {
		list-style: none;
		margin: 8px 0 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}

	.rows li {
		position: relative;
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto auto;
		gap: 12px;
		align-items: center;
		padding: 6px 8px;
		border-radius: 6px;
		font-size: 0.85rem;
	}

	.bar {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 6px;
		background: var(--color-surface-hover);
		z-index: 0;
	}

	.name,
	.num {
		position: relative;
		z-index: 1;
	}

	.name {
		font-family: var(--font-mono, monospace);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.plain {
		font-family: inherit;
	}

	.num {
		font-variant-numeric: tabular-nums;
		text-align: right;
	}

	.muted {
		color: var(--color-text-muted);
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
		}

		.page-grid {
			gap: 16px;
		}

		.lists {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
	}

	@media (min-width: 1024px) {
		.thirds {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
</style>
