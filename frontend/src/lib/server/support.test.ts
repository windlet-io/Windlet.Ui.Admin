import { describe, expect, it } from 'vitest';
import { inboxOf, requestedReply, threadOf } from './support';

const ID = 'a1b2c3d4-0000-4000-8000-000000000001';

describe('what the support page reads', () => {
	it('keeps the lines of what a person wrote, drops what cannot be shown, and never breaks on a lone surrogate', () => {
		const { threads, feedbacks, waiting } = inboxOf(
			{ waiting: 3, threads: [{ account: 'acct-1', waiting_since: '2026-11-03T10:00:00Z', last_message_at: 'not a time', last_message: 'one\ntwo\u0007\ud800', page: '', messages: 2, unanswered: 'x' }] },
			{ feedbacks: [{ id: 'm-1', account: 'acct-1', message: 'hello', page: '/a', context: { route: '/a', blank: ' ', count: 3 }, trail: ['10:00:00 opened /a', 7], at: '2026-11-03T10:00:00Z' }] }
		);
		expect(waiting).toBe(3);
		expect(threads[0]).toEqual({ account: 'acct-1', waiting_since: '2026-11-03T10:00:00Z', last_message_at: null, last_message: 'one\ntwo\ufffd', page: null, messages: 2, unanswered: 0 });
		expect(feedbacks[0]).toMatchObject({ context: { route: '/a' }, trail: ['10:00:00 opened /a'] });
	});

	it('reads an empty answer as nothing waiting', () => {
		expect(inboxOf({}, {})).toEqual({ waiting: 0, threads: [], feedbacks: [] });
		expect(threadOf('acct-1', {})).toEqual({ account: 'acct-1', messages: [], last_author: null });
	});

	it('takes only the email states it knows, and only the author it knows as an answer', () => {
		const { messages } = threadOf('acct-1', {
			messages: [
				{ id: 'r-1', author: 'support', message: 'a', at: '2026-11-03T10:00:00Z', answered_by: 'admin-1', answered_by_self: true, email: 'closed' },
				{ id: 'r-2', author: 'support', message: 'b', at: '2026-11-03T10:00:00Z', email: 'pending' },
				{ id: 'm-1', author: 'someone', message: 'c', at: '2026-11-03T10:00:00Z', answered_by_self: 'yes' }
			]
		});
		expect(messages.map((m) => m.email)).toEqual(['closed', null, null]);
		expect(messages.map((m) => m.author)).toEqual(['support', 'support', 'user']);
		expect(messages.map((m) => m.answered_by_self)).toEqual([true, false, false]);
	});
});

describe('an answer asked for', () => {
	it('names its id and words, cleaned and within the bound', () => {
		expect(requestedReply({ replyId: ID, message: '  line one\nline two\u0007 ' })).toEqual({ replyId: ID, message: 'line one\nline two' });
	});

	it.each([[null], [{}], [{ replyId: 'not-a-uuid', message: 'a' }], [{ replyId: ID, message: '   ' }], [{ replyId: ID, message: 7 }], [{ replyId: ID, message: 'x'.repeat(4001) }], [{ replyId: ID, message: '\ud800' }]])('refuses %j', (body) => {
		expect(requestedReply(body)).toBeNull();
	});
});
