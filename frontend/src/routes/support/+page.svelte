<script lang="ts">
	import { onMount } from 'svelte';
	import { isSupportFact } from '#lib/adminEvents.js';
	import type { SupportInbox } from '#lib/apiTypes.js';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import Pager from '#lib/components/Pager.svelte';
	import Tabs from '#lib/components/Tabs.svelte';
	import { BRAND } from '#lib/config.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { SUPPORT_HREF, supportHref } from '#lib/navItems.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { Paging } from '#lib/state/paging.svelte.js';
	import { ensureUserLoaded, onSessionReturn, session } from '#lib/state/session.svelte.js';
	import { DATA_NOTE, messagesCut, rowKey, waitingCut } from '#lib/supportView.js';

	const res = new OwnResource<SupportInbox>();
	res.rereadOnFacts(isSupportFact);
	onSessionReturn(connectLive);

	let tab = $state('waiting');
	const waitingPaging = new Paging('support-waiting');
	const messagesPaging = new Paging('support-messages');
	const threadsShown = $derived(waitingPaging.of(res.data?.threads ?? []));
	const feedbacksShown = $derived(messagesPaging.of(res.data?.feedbacks ?? []));

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		void res.load(SUPPORT_HREF);
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Support · {BRAND}</title>
</svelte:head>

{#snippet row(account: string, when: string | null, words: string, page: string | null, extra: string)}
	<li>
		<a class="row" href={supportHref(account)}>
			<span class="meta"><span class="account" title={account}>{account}</span><span>{formatTime(when)}</span>{#if extra}<span>{extra}</span>{/if}</span>
			<span class="words">{words}</span>
			{#if page}<span class="meta page">{page}</span>{/if}
		</a>
	</li>
{/snippet}

<div class="app">
	<Header title="Support" subtitle={BRAND} titleAs="h1" />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(SUPPORT_HREF)} signInBody="Support is for the platform's admins." />

		{#if res.data}
			<div class="page-grid">
				<ContentCard title="Who wrote to Windlet" subtitle={DATA_NOTE} info>
					<Tabs tabs={[{ id: 'waiting', label: 'Waiting', count: res.data.waiting }, { id: 'all', label: 'All messages' }]} bind:active={tab} label="Support" />
					<div id="panel-waiting" class="pane" role="tabpanel" aria-labelledby="tab-waiting" hidden={tab !== 'waiting'}>
						{#if res.data.threads.length === 0}
							<EmptyState title="Nobody is waiting" description="Someone who writes shows here, the longest wait first." />
						{:else}
							<ul class="rows">
								{#each threadsShown.items as thread (thread.account)}
									{@render row(thread.account, thread.waiting_since, thread.last_message, thread.page, thread.unanswered === 1 ? '1 waiting' : `${thread.unanswered} waiting`)}
								{/each}
							</ul>
							<Pager shown={threadsShown} paging={waitingPaging} label="Pages of who is waiting" />
							{#if waitingCut(res.data.threads.length, res.data.waiting)}<p class="cut">{waitingCut(res.data.threads.length, res.data.waiting)}</p>{/if}
						{/if}
					</div>
					<div id="panel-all" class="pane" role="tabpanel" aria-labelledby="tab-all" hidden={tab !== 'all'}>
						{#if res.data.feedbacks.length === 0}
							<EmptyState title="Nobody has written yet" description="Every message shows here, the newest first, answered or not." />
						{:else}
							<ul class="rows">
								{#each feedbacksShown.items as feedback (rowKey(feedback))}
									{@render row(feedback.account, feedback.at, feedback.message, feedback.page, '')}
								{/each}
							</ul>
							<Pager shown={feedbacksShown} paging={messagesPaging} label="Pages of messages" />
							{#if messagesCut(res.data.feedbacks.length)}<p class="cut">{messagesCut(res.data.feedbacks.length)}</p>{/if}
						{/if}
					</div>
				</ContentCard>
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

	.page-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 12px;
		max-width: 1040px;
		width: 100%;
		margin: 0 auto;
	}

	.pane {
		padding-top: 12px;
	}

	.pane[hidden] {
		display: none;
	}

	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
		padding: 12px;
		border: 1px solid var(--color-border);
		border-radius: 10px;
		color: inherit;
		text-decoration: none;
	}

	.row:hover,
	.row:focus-visible {
		border-color: var(--color-accent);
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
		min-width: 0;
	}

	.account {
		font-family: var(--font-mono, monospace);
		overflow-wrap: anywhere;
	}

	.page {
		overflow-wrap: anywhere;
	}

	.cut {
		margin: 10px 0 0;
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
	}

	.words {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		white-space: pre-line;
		overflow-wrap: anywhere;
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
