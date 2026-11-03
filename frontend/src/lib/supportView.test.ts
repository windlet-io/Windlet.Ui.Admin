import { describe, expect, it } from 'vitest';
import type { SupportMessage } from './apiTypes';
import { attached, authorWords, canSend, draftAfterRefusal, emailWords, failureWords, idForWords, LIST_LIMIT, messagesCut, NOT_CONFIRMED, rowKey, SUPPORT_MESSAGE_MAX, THREAD_LIMIT, threadCut, waitingCut, withPending } from './supportView';

const message = (id: string): SupportMessage => ({ id, author: 'support', message: 'hello', page: null, context: {}, trail: [], at: '2026-11-03T10:00:00Z', answered_by: null, answered_by_self: true, email: null });

describe('the thread on the screen', () => {
	it('keeps an answer sent until the reading tells it, whatever case its id comes back in', () => {
		const id = 'A1B2C3D4-0000-4000-8000-000000000001';
		expect(withPending([message('one')], [message(id)]).map((m) => m.id)).toEqual(['one', id]);
		expect(withPending([message(id.toLowerCase())], [message(id)]).map((m) => m.id)).toEqual([id.toLowerCase()]);
	});

	it('keeps the id of words the platform refused, so sending them again is one answer, and other words get their own', () => {
		const mint = () => 'new';
		expect(idForWords(null, 'hello', mint)).toBe('new');
		expect(idForWords({ id: 'old', text: 'hello' }, 'hello', mint)).toBe('old');
		expect(idForWords({ id: 'old', text: 'hello' }, 'hello again', mint)).toBe('new');
	});

	it('gives refused words back without losing what was typed since', () => {
		expect(draftAfterRefusal('first', '')).toBe('first');
		expect(draftAfterRefusal('first', 'second')).toBe('first\nsecond');
	});

	it("shows the platform's own words on a refusal, and says sending again counts once when none came back", () => {
		expect(failureWords({ error: 'That account is closed.' })).toBe('That account is closed.');
		expect(failureWords({})).toBe(NOT_CONFIRMED);
		expect(failureWords(null)).toBe(NOT_CONFIRMED);
	});

	it('sends only words within the bound, and nothing while one is on its way', () => {
		expect(canSend('hello', false)).toBe(true);
		expect(canSend('hello', true)).toBe(false);
		expect(canSend('   ', false)).toBe(false);
		expect(canSend('x'.repeat(SUPPORT_MESSAGE_MAX), false)).toBe(true);
		expect(canSend('x'.repeat(SUPPORT_MESSAGE_MAX + 1), false)).toBe(false);
	});

	it('says what came of each email in words, and that a closed account gets none', () => {
		expect(emailWords('sent')).toBe('emailed');
		expect(emailWords('refused')).toContain('could not be delivered');
		expect(emailWords('closed')).toContain('account closed');
		expect(emailWords(null)).toBe('no email yet');
	});

	it('names who spoke: the person, you, or another administrator by the start of their id', () => {
		expect(authorWords({ author: 'user', answered_by: null, answered_by_self: false })).toBe('The person');
		expect(authorWords({ author: 'support', answered_by: 'abcdef012345', answered_by_self: true })).toBe('You');
		expect(authorWords({ author: 'support', answered_by: 'abcdef012345', answered_by_self: false })).toBe('Administrator abcdef01');
		expect(authorWords({ author: 'support', answered_by: null, answered_by_self: false })).toBe('An administrator');
	});

	it('keeps two accounts apart when each holds a message under the same id', () => {
		expect(rowKey({ account: 'acct-1', id: 'm-1' })).not.toBe(rowKey({ account: 'acct-2', id: 'm-1' }));
	});

	it('says when a list or a conversation shows less than there is, and nothing when it shows it all', () => {
		expect(waitingCut(200, 250)).toBe('The 200 who have waited longest, of 250.');
		expect(waitingCut(3, 3)).toBeNull();
		expect(messagesCut(LIST_LIMIT)).toContain(`newest ${LIST_LIMIT}`);
		expect(messagesCut(LIST_LIMIT - 1)).toBeNull();
		expect(threadCut(THREAD_LIMIT)).toContain(`newest ${THREAD_LIMIT}`);
		expect(threadCut(THREAD_LIMIT - 1)).toBeNull();
	});

	it('says older messages may be left out when a list with no total fills its limit, never that some are', () => {
		expect(messagesCut(LIST_LIMIT)).toBe(`The newest ${LIST_LIMIT} messages; any older ones are not listed here.`);
		expect(threadCut(THREAD_LIMIT)).toBe(`The newest ${THREAD_LIMIT} messages of this conversation; any older ones are not shown.`);
	});

	it('offers what the client attached only when there is some', () => {
		expect(attached({ context: {}, trail: [] })).toBe(false);
		expect(attached({ context: { route: '/a' }, trail: [] })).toBe(true);
		expect(attached({ context: {}, trail: ['10:00:00 opened /a'] })).toBe(true);
	});
});
