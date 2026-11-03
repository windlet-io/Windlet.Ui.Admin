import type { RequestEvent } from '@sveltejs/kit';
import type { CommandAccepted, OpenSupportThread, SupportEmail, SupportFeedback, SupportInbox, SupportMessage, SupportThread } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { LIST_LIMIT, SUPPORT_MESSAGE_MAX, THREAD_LIMIT } from '#lib/supportView.js';
import { FetchError } from './fetchTyped';
import { mockSupportInbox, mockSupportReply, mockSupportThread } from './mockData';
import { apiErrorText, proxyQueries, refusalOf } from './proxy';
import { sanitiseText } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { getApiOrigin, isMockMode, json } from './utils';

const REPLY_TIMEOUT_MS = 30_000;
const REPLY = { type: 'SubmitSupportReply', dataschema: 'submit-support-reply/1.0' } as const;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const WORDS_MAX = SUPPORT_MESSAGE_MAX;
const SHORT_MAX = 300;
const TRAIL_MAX = 160;
export const REPLY_UNCONFIRMED = 'The platform did not confirm that in time. Sending the same words again counts once.';

type Raw = Record<string, unknown>;

function words(value: unknown, max: number): string {
	return sanitiseText(typeof value === 'string' ? value.toWellFormed() : '', max);
}

function moment(value: unknown): string | null {
	return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : null;
}

function contextOf(value: unknown): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
	const context: Record<string, string> = {};
	for (const [key, entry] of Object.entries(value as Raw)) {
		const clean = words(entry, SHORT_MAX);
		const name = words(key, 64);
		if (name && clean) context[name] = clean;
	}
	return context;
}

function trailOf(value: unknown): string[] {
	return Array.isArray(value) ? value.map((line) => words(line, TRAIL_MAX)).filter(Boolean) : [];
}

function pageOf(value: unknown): string | null {
	return words(value, SHORT_MAX) || null;
}

function emailOf(value: unknown): SupportEmail {
	return value === 'sent' || value === 'refused' || value === 'closed' ? value : null;
}

function count(value: unknown): number {
	return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function inboxOf(open: { threads?: Raw[]; waiting?: unknown }, all: { feedbacks?: Raw[] }): SupportInbox {
	return {
		waiting: count(open.waiting),
		threads: (open.threads ?? []).map(
			(t): OpenSupportThread => ({
				account: words(t.account, 64),
				waiting_since: moment(t.waiting_since),
				last_message_at: moment(t.last_message_at),
				last_message: words(t.last_message, WORDS_MAX),
				page: pageOf(t.page),
				messages: count(t.messages),
				unanswered: count(t.unanswered)
			})
		),
		feedbacks: (all.feedbacks ?? []).map(
			(f): SupportFeedback => ({
				id: words(f.id, 64),
				account: words(f.account, 64),
				message: words(f.message, WORDS_MAX),
				page: pageOf(f.page),
				context: contextOf(f.context),
				trail: trailOf(f.trail),
				at: moment(f.at) ?? ''
			})
		)
	};
}

export function threadOf(account: string, answer: { messages?: Raw[]; last_author?: unknown }): SupportThread {
	return {
		account,
		messages: (answer.messages ?? []).map(
			(m): SupportMessage => ({
				id: words(m.id, 64),
				author: m.author === 'support' ? 'support' : 'user',
				message: words(m.message, WORDS_MAX),
				page: pageOf(m.page),
				context: contextOf(m.context),
				trail: trailOf(m.trail),
				at: moment(m.at) ?? '',
				answered_by: words(m.answered_by, 64) || null,
				answered_by_self: m.answered_by_self === true,
				email: emailOf(m.email)
			})
		),
		last_author: answer.last_author === 'user' || answer.last_author === 'support' ? answer.last_author : null
	};
}

export function requestedReply(body: unknown): { replyId: string; message: string } | null {
	if (!body || typeof body !== 'object') return null;
	const { replyId, message } = body as { replyId?: unknown; message?: unknown };
	if (typeof replyId !== 'string' || !UUID.test(replyId)) return null;
	if (typeof message !== 'string' || !message.isWellFormed()) return null;
	const clean = sanitiseText(message, WORDS_MAX + 1);
	return clean && clean.length <= WORDS_MAX ? { replyId, message: clean } : null;
}

export function readInbox(event: RequestEvent): Promise<Response> {
	return proxyQueries<SupportInbox>(event, {
		read: async (run) => {
			const [open, all] = await Promise.all([run<{ threads?: Raw[]; waiting?: unknown }>('list-open-support-threads', { limit: String(LIST_LIMIT) }), run<{ feedbacks?: Raw[] }>('list-feedbacks', { limit: String(LIST_LIMIT) })]);
			return inboxOf(open, all);
		},
		mock: () => inboxOf(mockSupportInbox(), mockSupportInbox())
	});
}

export function readThread(event: RequestEvent, account: string): Promise<Response> {
	if (!ACCOUNT.test(account)) return Promise.resolve(json({ error: 'Not found.' }, 404));
	return proxyQueries<SupportThread>(event, {
		read: async (run) => threadOf(account, await run<{ messages?: Raw[]; last_author?: unknown }>('get-account-support-thread', { account, limit: String(THREAD_LIMIT) })),
		mock: () => threadOf(account, mockSupportThread())
	});
}

export async function submitReply(event: RequestEvent, account: string): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	if (!ACCOUNT.test(account)) return json({ error: 'Not found.' }, 404);
	const wanted = requestedReply(await event.request.json().catch(() => null));
	if (!wanted) return json({ error: `Write an answer of at most ${SUPPORT_MESSAGE_MAX} characters.` }, 400);
	if (isMockMode()) return json(mockSupportReply(wanted.replyId), 201);
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const payload = { ReplyId: wanted.replyId, TenantId: account, Message: wanted.message };
		const accepted = (await sendCloudEventCommand(event, createCloudEvent({ source: 'windlet-ui-admin', ...REPLY, payload }), REPLY_TIMEOUT_MS)) as Partial<CommandAccepted> | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null }, 201);
	} catch (err) {
		console.error(`[support] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 504) return json({ error: REPLY_UNCONFIRMED }, 503);
		if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err) }, 503);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}
