<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { touchesThread } from '#lib/adminEvents.js';
	import type { SupportMessage, SupportThread } from '#lib/apiTypes.js';
	import ConfirmModal from '#lib/components/ConfirmModal.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import ContextNav from '#lib/components/ContextNav.svelte';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import Header from '#lib/components/Header.svelte';
	import LoadState from '#lib/components/LoadState.svelte';
	import MobileBottomNav from '#lib/components/MobileBottomNav.svelte';
	import { BRAND } from '#lib/config.js';
	import { formatTime } from '#lib/format.js';
	import { OwnResource } from '#lib/loader.svelte.js';
	import { breadcrumbOf, supportHref } from '#lib/navItems.js';
	import { connectLive } from '#lib/state/live.svelte.js';
	import { ensureUserLoaded, onSessionReturn, recheckSession, session } from '#lib/state/session.svelte.js';
	import { attached, authorWords, canSend, DATA_NOTE, draftAfterRefusal, emailWords, idForWords, REPLY_WARNING, SUPPORT_MESSAGE_MAX, threadCut, withPending } from '#lib/supportView.js';

	const account = $derived(page.params.account ?? '');
	const href = $derived(supportHref(account));

	const res = new OwnResource<SupportThread>();
	res.rereadOnFacts((fact) => touchesThread(fact, account));
	onSessionReturn(connectLive);

	let draft = $state('');
	let asking = $state(false);
	let sending = $state<string | null>(null);
	let failure = $state('');
	let refused = $state<{ id: string; text: string } | null>(null);
	let pending = $state.raw<SupportMessage[]>([]);

	const messages = $derived(withPending(res.data?.messages ?? [], pending));

	async function send() {
		asking = false;
		if (!canSend(draft, sending !== null)) return;
		const text = draft.trim();
		const id = idForWords(refused, text, () => crypto.randomUUID());
		sending = id;
		failure = '';
		pending = [...pending, { id, author: 'support', message: text, page: null, context: {}, trail: [], at: new Date().toISOString(), answered_by: null, answered_by_self: true, email: null }];
		draft = '';
		try {
			const answer = await fetch(href, {
				method: 'POST',
				credentials: 'include',
				headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
				body: JSON.stringify({ replyId: id, message: text })
			});
			if (!answer.ok) {
				const body = (await answer.json().catch(() => null)) as { error?: string } | null;
				if (answer.status === 401) void recheckSession();
				throw new Error(body?.error || 'That did not send. Try again in a moment.');
			}
			refused = null;
		} catch (err) {
			pending = pending.filter((m) => m.id !== id);
			draft = draftAfterRefusal(text, draft);
			refused = { id, text };
			failure = err instanceof Error ? err.message : 'That did not send. Try again in a moment.';
		} finally {
			sending = null;
		}
	}

	onMount(() => {
		void ensureUserLoaded().then(() => {
			if (session.user?.authenticated) connectLive();
		});
		void res.load(href);
		return () => res.dispose();
	});
</script>

<svelte:head>
	<title>Support · {BRAND}</title>
</svelte:head>

<div class="app">
	<Header title={account} breadcrumb={breadcrumbOf(page.url.pathname.replace(/\/$/, ''))} />
	<ContextNav />
	<main class="content">
		<LoadState loading={res.loading} anonymous={res.anonymous} error={res.error} onretry={() => res.load(href)} signInBody="Support is for the platform's admins." />

		{#if res.data}
			<div class="page-grid">
				<ContentCard title="The conversation" subtitle={DATA_NOTE}>
					{#if threadCut(res.data.messages.length)}<p class="cut">{threadCut(res.data.messages.length)}</p>{/if}
					{#if messages.length === 0}
						<EmptyState title="Nothing written" description="This account has not written to Windlet." />
					{:else}
						<ol class="thread">
							{#each messages as message (message.id)}
								<li class="message" class:ours={message.author === 'support'}>
									<p class="words">{message.message}</p>
									<p class="meta">
										<span>{authorWords(message)}</span>
										<span>{formatTime(message.at)}</span>
										{#if message.page}<span class="page-path">{message.page}</span>{/if}
										{#if message.id === sending}
											<span>sending…</span>
										{:else if message.author === 'support'}
											<span>{emailWords(message.email)}</span>
										{/if}
									</p>
									{#if attached(message)}
										<details class="attached">
											<summary>What their client attached</summary>
											{#if Object.keys(message.context).length > 0}
												<dl>
													{#each Object.entries(message.context) as [key, value] (key)}
														<dt>{key}</dt>
														<dd>{value}</dd>
													{/each}
												</dl>
											{/if}
											{#if message.trail.length > 0}
												<ol class="trail">
													{#each message.trail as line, i (i)}
														<li>{line}</li>
													{/each}
												</ol>
											{/if}
										</details>
									{/if}
								</li>
							{/each}
						</ol>
					{/if}
				</ContentCard>

				<ContentCard title="Answer" subtitle="The person reads this as coming from Windlet, never from you by name.">
					<textarea aria-label="Your answer" rows="5" maxlength={SUPPORT_MESSAGE_MAX} placeholder="What would you like to tell them?" bind:value={draft}></textarea>
					{#if failure}<p class="error" role="alert">{failure}</p>{/if}
					<div class="actions">
						<span class="count">{SUPPORT_MESSAGE_MAX - draft.length}</span>
						<button type="button" class="btn-primary" disabled={!canSend(draft, sending !== null)} onclick={() => (asking = true)}>{sending ? 'Sending…' : 'Send'}</button>
					</div>
				</ContentCard>
			</div>
		{/if}
	</main>
	{#if session.user?.authenticated}
		<MobileBottomNav />
	{/if}
</div>

<ConfirmModal show={asking} title="Send this answer?" confirmLabel="Send it" cancelLabel="Cancel" onconfirm={send} oncancel={() => (asking = false)}>
	{REPLY_WARNING}
</ConfirmModal>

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
		max-width: 800px;
		width: 100%;
		margin: 0 auto;
	}

	.cut {
		margin: 0 0 10px;
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
	}

	.thread,
	.trail {
		list-style: none;
		margin: 0;
		padding: 0;
	}

	.thread {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 10px;
	}

	.message {
		padding: 10px 12px;
		border: 1px solid var(--color-border);
		border-radius: 10px;
		min-width: 0;
		max-width: 90%;
		justify-self: start;
	}

	.message.ours {
		justify-self: end;
		border-color: var(--color-accent);
	}

	.words {
		margin: 0;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 10px;
		margin: 6px 0 0;
		font-size: 0.78rem;
		color: var(--color-text-tertiary);
	}

	.page-path {
		overflow-wrap: anywhere;
	}

	.attached {
		margin-top: 8px;
		font-size: 0.82rem;
		color: var(--color-text-secondary);
	}

	.attached summary {
		cursor: pointer;
	}

	dl {
		display: grid;
		grid-template-columns: minmax(0, auto) minmax(0, 1fr);
		gap: 2px 10px;
		margin: 8px 0 0;
	}

	dt {
		color: var(--color-text-tertiary);
	}

	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}

	.trail {
		margin-top: 8px;
		font-family: var(--font-mono, monospace);
		overflow-wrap: anywhere;
	}

	textarea {
		display: block;
		width: 100%;
		box-sizing: border-box;
		padding: 10px 12px;
		font: inherit;
		font-size: 16px;
		color: var(--color-text-primary);
		background: var(--color-bg-secondary);
		border: 1px solid var(--color-border);
		border-radius: 10px;
		resize: vertical;
	}

	.actions {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-top: 10px;
	}

	.count {
		font-size: 0.8rem;
		color: var(--color-text-tertiary);
	}

	.error {
		margin: 8px 0 0;
		font-size: 0.85rem;
		color: var(--color-danger);
	}

	@media (min-width: 769px) {
		.content {
			padding: 20px;
			gap: 16px;
		}
	}
</style>
