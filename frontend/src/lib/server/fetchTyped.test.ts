import { describe, expect, it, vi } from 'vitest';
import { fetchRemoteApiWithAuth, FetchError, withSession } from './fetchTyped';

const signedIn = { cookies: { get: (name: string) => (name === 'hanko' ? 'jwt-1' : undefined) } };
const signedOut = { cookies: { get: () => undefined } };

describe('withSession', () => {
	it("sends the admin's Hanko session as a bearer and asks for the admin scope", () => {
		const headers = withSession(signedIn, { Accept: 'text/event-stream' });
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('x-scope')).toBe('admin');
		expect(headers.get('Accept')).toBe('text/event-stream');
	});

	it('asks for the admin scope even with no session, and sends no bearer', () => {
		const headers = withSession(signedOut);
		expect(headers.get('Authorization')).toBeNull();
		expect(headers.get('x-scope')).toBe('admin');
	});

	it('lets no caller name another scope', () => {
		expect(withSession(signedIn, { 'x-scope': 'tenant' }).get('x-scope')).toBe('admin');
	});
});

describe('fetchRemoteApiWithAuth', () => {
	it('sends the session and the scope on every request, and reads the answer as JSON', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ nodes: [] }), { status: 200 }));
		const body = await fetchRemoteApiWithAuth<{ nodes: unknown[] }>(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q');
		expect(body).toEqual({ nodes: [] });
		const [, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		const headers = new Headers(init.headers);
		expect(headers.get('x-scope')).toBe('admin');
		expect(headers.get('Authorization')).toBe('Bearer jwt-1');
		expect(headers.get('Accept')).toBe('application/json');
	});

	it("raises the API's refusal with its status and body", async () => {
		const fetchFn = vi.fn(async () => new Response('no', { status: 403 }));
		await expect(fetchRemoteApiWithAuth(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q')).rejects.toMatchObject({ status: 403, body: 'no' });
		await expect(fetchRemoteApiWithAuth(signedIn, fetchFn as unknown as typeof fetch, 'https://api.example/q')).rejects.toBeInstanceOf(FetchError);
	});
});
