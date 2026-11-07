<script lang="ts">
	import { onMount } from 'svelte';
	import type { LogsAnswer, LogSummary } from '#lib/apiTypes.js';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import LogFilters from '#lib/components/LogFilters.svelte';
	import LogLevels from '#lib/components/LogLevels.svelte';
	import LogLines from '#lib/components/LogLines.svelte';
	import LogServices from '#lib/components/LogServices.svelte';
	import LogTimeline from '#lib/components/LogTimeline.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import { BRAND } from '#lib/config.js';
	import { fetchOwn, OwnFetchError } from '#lib/fetchOwn.js';
	import { folds, LIVE_TABLE_MAX, unseen, notYetStored, recentLines, SETTLE_MS, slid, summaryWith, tableWith, type PlatformLogs } from '#lib/liveLogs.js';
	import { EMPTY_TABLE, heldPast, logsPath, NO_LOG_FILTER, readingFurther, orderBy, released, tableHeld, toggledLine, withFirstRead, withOlder, withRead, type LogFilterState, type LogTable } from '#lib/logFilter.js';
	import { connectLive, live, onPlatformLogs, toldPlatformLogs } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session, whenSessionResolved } from '#lib/state/session.svelte.js';

	const READ_FAILED = 'The logs could not be read.';

	let loading = $state(true);
	let anonymous = $state(false);
	let unavailable = $state(false);
	let error = $state('');
	let paused = $state(false);
	let loadingMore = $state(false);
	let filter = $state.raw<LogFilterState>(NO_LOG_FILTER);
	let summary = $state.raw<LogSummary | null>(null);
	let table = $state.raw<LogTable>(EMPTY_TABLE);
	const linePaging = new Paging('log-lines');
	const linesShown = $derived(linePaging.of(table.lines));
	let asked = 0;
	let reading = 0;
	let unread = false;
	let behind = false;
	let inFlight = false;
	let readAgain = false;
	let settle: ReturnType<typeof setTimeout> | null = null;
	let seenOpened = live.opened;
	let wasHeld = false;

	onSessionReturn(() => {
		connectLive();
		void refresh();
	});

	function streamRead(): void {
		if (paused || session.expired || document.visibilityState !== 'visible') {
			behind = true;
			return;
		}
		if (inFlight) {
			readAgain = true;
			return;
		}
		void refresh();
	}

	function settled(): void {
		settle ??= setTimeout(() => {
			settle = null;
			streamRead();
		}, SETTLE_MS);
	}

	function shown(): void {
		if (document.visibilityState === 'visible' && behind && !paused) void refresh();
	}

	function heard(told: PlatformLogs): void {
		if (loading || anonymous || unavailable || !summary) return;
		if (paused) {
			behind = true;
			return;
		}
		if (told.missed || !folds(filter)) return settled();
		if (slid(filter, summary, Date.now())) return streamRead();
		const fresh = unseen(told.lines, table.lines);
		summary = summaryWith(summary, filter, fresh);
		if (tableHeld(table) || document.visibilityState !== 'visible') {
			behind = true;
			return;
		}
		table = tableWith(table, filter, fresh);
		if (table.lines.length > LIVE_TABLE_MAX) streamRead();
	}

	$effect(() => {
		if (live.opened === seenOpened) return;
		seenOpened = live.opened;
		settled();
	});

	$effect(() => {
		const held = tableHeld(table);
		if (wasHeld && !held && behind) void refresh();
		wasHeld = held;
	});

	function togglePause(): void {
		paused = !paused;
		if (!paused && behind) void refresh();
	}

	function failed(err: unknown): void {
		if (err instanceof OwnFetchError && err.status === 401) void recheckSession();
		if (err instanceof OwnFetchError && err.status === 404) {
			unavailable = true;
			error = '';
			return;
		}
		unavailable = false;
		if (unread) {
			summary = null;
			table = EMPTY_TABLE;
		}
		error = err instanceof OwnFetchError ? err.message : READ_FAILED;
	}

	async function refresh(): Promise<void> {
		const ask = ++asked;
		inFlight = true;
		try {
			const answer = await fetchOwn<LogsAnswer>(logsPath(filter, Date.now(), null, linePaging.size));
			if (ask !== asked) return;
			const first = unread;
			unread = false;
			unavailable = false;
			error = '';
			const told = notYetStored(recentLines(toldPlatformLogs(), Date.now()), answer.lines, answer.after, filter);
			summary = answer.summary && told.length > 0 ? summaryWith(answer.summary, filter, told) : answer.summary;
			const read = first ? withFirstRead(table, answer) : withRead(table, answer);
			table = tableHeld(read) ? read : tableWith(read, filter, told);
			if (!tableHeld(read)) behind = false;
		} catch (err) {
			if (ask === asked) failed(err);
		} finally {
			if (ask === asked) {
				loading = false;
				inFlight = false;
				if (readAgain) {
					readAgain = false;
					streamRead();
				}
			}
		}
	}

	async function older(): Promise<boolean> {
		const cursor = table.after;
		if (!cursor || loadingMore) return false;
		const read = reading;
		const hadReadFurther = table.readFurther;
		loadingMore = true;
		table = readingFurther(table);
		try {
			const answer = await fetchOwn<LogsAnswer>(logsPath(filter, Date.now(), cursor, linePaging.size));
			if (read !== reading) return false;
			error = '';
			table = withOlder(table, answer);
			return answer.lines.length > 0;
		} catch (err) {
			if (read === reading) {
				table = { ...table, readFurther: hadReadFurther };
				failed(err);
			}
			return false;
		} finally {
			if (read === reading) loadingMore = false;
		}
	}

	function fromTheTop(): void {
		reading += 1;
		loadingMore = false;
		linePaging.page = 1;
		table = { ...released(table), after: null };
		void refresh();
	}

	function applyFilter(next: LogFilterState): void {
		filter = next;
		unread = true;
		fromTheTop();
	}

	function retry(): void {
		loading = true;
		error = '';
		void refresh();
	}

	async function start(): Promise<void> {
		if ((await whenSessionResolved()) === 'anonymous') {
			anonymous = true;
			loading = false;
			return;
		}
		connectLive();
		await refresh();
	}

	onMount(() => {
		void ensureUserLoaded();
		void start();
		const stop = onPlatformLogs(heard);
		document.addEventListener('visibilitychange', shown);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', shown);
			if (settle) clearTimeout(settle);
			settle = null;
			asked += 1;
			reading += 1;
		};
	});
</script>

<svelte:head>
	<title>Logs · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header title="Logs" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState {loading} {anonymous} error={summary || unavailable ? '' : error} onretry={retry} signInBody="The platform's logs are for its admins." />

		{#if !loading && !anonymous}
			<div class="logs">
				<LogFilters {filter} {paused} held={tableHeld(table)} onchange={applyFilter} ontogglepause={togglePause} onrefresh={fromTheTop} />

				{#if unavailable}
					<EmptyState title="This host has no log store" description="The API here does not serve the log queries, so there is nothing to read. It says nothing about what the platform's services logged." />
				{:else if summary}
					{#if error}<p class="error" role="alert">{error}</p>{/if}
					<div class="overview">
						<LogServices services={summary.services} {filter} onchange={applyFilter} />
						<LogLevels lines={summary.lines} errors={summary.errors} levels={summary.levels} selected={filter.level} onchange={(level) => applyFilter({ ...filter, level })} />
						<LogTimeline points={summary.timeline} bucket={summary.bucket} />
					</div>
					<LogLines
						lines={linesShown.items}
						sort={filter.sort}
						order={filter.order}
						onsort={(column) => applyFilter(orderBy(filter, column))}
						open={table.open}
						ontoggle={(id) => (table = toggledLine(table, id))}
						onfollow={(correlationId) => applyFilter({ ...filter, correlationId })}
					>
						{#snippet footer()}
							<Pager shown={linesShown} paging={linePaging} label="Pages of lines" more={{ has: table.after !== null, reading: loadingMore, read: older }} onpage={(page) => (table = heldPast(table, page))} />
						{/snippet}
					</LogLines>
				{/if}
			</div>
		{/if}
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
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		gap: 12px;
		box-sizing: border-box;
	}

	.logs {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 20px;
		min-width: 0;
	}

	.overview {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}

	.error {
		margin: 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}

	@media (min-width: 900px) {
		.overview {
			flex-direction: row;
			flex-wrap: wrap;
		}
	}
</style>
