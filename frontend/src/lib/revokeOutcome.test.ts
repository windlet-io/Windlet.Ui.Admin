import { describe, expect, it } from 'vitest';
import { outcomeOfFailure, outcomeOfRevoke } from './revokeOutcome';

describe('what a revoke\'s answer means for the page', () => {
	it('waits for the fact of a revoke the API took', () => {
		expect(outcomeOfRevoke(201, null)).toEqual({ error: '', waitForFact: true, recheckSession: false });
	});

	it("waits for the fact of a revoke whose answer timed out, showing the route's words", () => {
		expect(outcomeOfRevoke(503, { error: 'Timed out.', unconfirmed: true })).toEqual({ error: 'Timed out.', waitForFact: true, recheckSession: false });
	});

	it("shows a 503's words with Revoke at hand, and the fact still clears the key if the API had sent it", () => {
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

describe('what a failure while revoking means for the page', () => {
	it('says a revoke that never reached the route could not be sent, with Revoke at hand', () => {
		expect(outcomeOfFailure(false, null)).toEqual({ error: 'The revoke could not be sent. Check your connection and try again.', notShowing: false });
	});

	it('says a failed re-read after a sent revoke could not read the key, with Check again', () => {
		expect(outcomeOfFailure(true, null)).toEqual({ error: 'The key could not be read. Check your connection and try again.', notShowing: true });
	});

	it("prefers the route's own words", () => {
		expect(outcomeOfFailure(true, 'Sign in to see this.')).toEqual({ error: 'Sign in to see this.', notShowing: true });
	});
});
