import { describe, expect, it, vi } from 'vitest';
import { fetchRemoteApiWithAuth, FetchError, withSession } from './fetchTyped';

const signedIn = { cookies: { get: (name: string) => (name === 'hanko' ? 'jwt-1' : undefined) } };
const signedOut = { cookies: { get: () => undefined } };

describe('withSession', () => {
	it("sends the admin's Hanko session as a bearer and keeps what the caller asked for", () => {
		const headers = withSession(signedIn, { Accept: 'text/event-stream' });
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Accept')).toBe('text/event-stream');
	});

	it('is the one that names the caller: it drops any Authorization and any lane header the caller supplied, then sets the bearer from the cookie', () => {
		const supplied = { Authorization: 'Bearer someone-else', 'X-Scope': 'admin', 'x-lane': 'admin', Accept: 'application/json' };
		const headers = withSession(signedIn, supplied);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect([...headers.keys()].sort()).toEqual(['accept', 'authorization']);
	});

	it('sends nothing as the caller with no session, whatever the caller supplied', () => {
		const headers = withSession(signedOut, { Authorization: 'Bearer someone-else', 'x-scope': 'admin' });
		expect([...headers.keys()]).toEqual([]);
	});

	it('sends no bearer with no session, and names no lane', () => {
		const headers = withSession(signedOut);
		expect(headers.get('Authorization')).toBeNull();
		expect([...headers.keys()]).toEqual([]);
	});
});

describe('fetchRemoteApiWithAuth', () => {
	it('sends the session on every request, and reads the answer as JSON', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ nodes: [] }), { status: 200 }));
		const body = await fetchRemoteApiWithAuth<{ nodes: unknown[] }>(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q');
		expect(body).toEqual({ nodes: [] });
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		const headers = new Headers(init.headers);
		expect([...headers.keys()].sort()).toEqual(['accept', 'authorization']);
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Accept')).toBe('application/json');
	});

	it("raises the API's refusal with its status and body", async () => {
		const fetchFn = vi.fn(async () => new Response('no', { status: 403 }));
		await expect(fetchRemoteApiWithAuth(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q')).rejects.toMatchObject({ status: 403, body: 'no' });
		await expect(fetchRemoteApiWithAuth(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q')).rejects.toBeInstanceOf(FetchError);
	});
});
