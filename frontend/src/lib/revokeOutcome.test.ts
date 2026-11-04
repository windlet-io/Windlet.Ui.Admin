import { describe, expect, it } from 'vitest';
import { answered, checked, checkFailed, checking, isBusy, keyGone, NO_REVOKE, notShowingYet, offersCheck, outcomeOfRevoke, sendFailed, sending } from './revokeOutcome';

describe("what a revoke's answer means for the page", () => {
	it('waits for the fact of a revoke the API took', () => {
		expect(outcomeOfRevoke(201, null)).toEqual({ error: '', waitForFact: true, recheckSession: false });
	});

	it("waits for the fact of a revoke whose answer timed out, showing the route's words", () => {
		expect(outcomeOfRevoke(503, { error: 'Timed out.', unconfirmed: true })).toEqual({ error: 'Timed out.', waitForFact: true, recheckSession: false });
	});

	it("shows a 503's words with Revoke at hand", () => {
		expect(outcomeOfRevoke(503, { error: 'The revocation is not confirmed yet.' })).toEqual({ error: 'The revocation is not confirmed yet.', waitForFact: false, recheckSession: false });
	});

	it("shows another refusal's words and waits for nothing", () => {
		expect(outcomeOfRevoke(422, { error: 'Refused.' })).toEqual({ error: 'Refused.', waitForFact: false, recheckSession: false });
	});

	it('checks the session again on a 401', () => {
		expect(outcomeOfRevoke(401, { error: 'Sign in.' })).toEqual({ error: 'Sign in.', waitForFact: false, recheckSession: true });
	});

	it('names the status when a refusal carries no words', () => {
		expect(outcomeOfRevoke(500, null).error).toBe('The revoke was not taken (HTTP 500).');
	});
});

describe('a revoke from its sending to the key gone', () => {
	const waiting = answered(sending(), outcomeOfRevoke(201, null));

	it('is busy from the sending until the fact', () => {
		expect(isBusy(sending())).toBe(true);
		expect(waiting.phase).toBe('waiting');
		expect(isBusy(waiting)).toBe(true);
	});

	it('says the key is gone when the fact comes, clearing everything', () => {
		expect(keyGone(waiting)).toEqual({ state: NO_REVOKE, say: true });
	});

	it('says the key is gone when the fact came before the answer, whatever the answer was', () => {
		expect(keyGone(sending())).toEqual({ state: NO_REVOKE, say: true });
	});

	it('clears a 503\'s words when the fact comes after them, since the API had sent it', () => {
		const refused = answered(sending(), outcomeOfRevoke(503, { error: 'The revocation is not confirmed yet.' }));
		expect(refused).toMatchObject({ phase: 'idle', error: 'The revocation is not confirmed yet.' });
		expect(keyGone(refused)).toEqual({ state: NO_REVOKE, say: true });
	});

	it('clears the not showing yet when a late fact comes', () => {
		expect(keyGone(notShowingYet(waiting))).toEqual({ state: NO_REVOKE, say: true });
	});

	it('says nothing of a key that was never there when no revoke was tried', () => {
		expect(keyGone(NO_REVOKE)).toEqual({ state: NO_REVOKE, say: false });
	});

	it('says not showing yet only of a revoke still waiting', () => {
		expect(notShowingYet(waiting)).toMatchObject({ phase: 'not-showing', error: '' });
		expect(notShowingYet(NO_REVOKE)).toBe(NO_REVOKE);
		const idle = answered(sending(), outcomeOfRevoke(422, { error: 'Refused.' }));
		expect(notShowingYet(idle)).toBe(idle);
	});

	it('offers Check again beside Revoke again until one is pressed', () => {
		const shown = notShowingYet(waiting);
		expect(offersCheck(shown)).toBe(true);
		expect(offersCheck(checking(shown))).toBe(true);
		expect(isBusy(checking(shown))).toBe(true);
		expect(offersCheck(sending())).toBe(false);
		expect(offersCheck(waiting)).toBe(false);
	});

	it('goes back to not showing yet when a check finds the key still there', () => {
		expect(checked(checking(notShowingYet(waiting)))).toMatchObject({ phase: 'not-showing', error: '', attempted: true });
	});

	it('keeps Check again when a check fails', () => {
		expect(checkFailed(checking(notShowingYet(waiting)), null)).toMatchObject({ phase: 'not-showing', error: 'The key could not be read. Check your connection and try again.' });
		expect(checkFailed(checking(notShowingYet(waiting)), 'Sign in to see this.').error).toBe('Sign in to see this.');
	});

	it('says a revoke that never reached the route could not be sent, with Revoke at hand', () => {
		expect(sendFailed(sending(), null)).toMatchObject({ phase: 'idle', error: 'The revoke could not be sent. Check your connection and try again.' });
		expect(sendFailed(sending(), 'Sign in to see this.').error).toBe('Sign in to see this.');
	});
});
