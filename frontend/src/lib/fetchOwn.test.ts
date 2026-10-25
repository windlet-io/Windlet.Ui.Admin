import { afterEach, describe, expect, it, vi } from 'vitest';
import { OwnFetchError, postOwn } from './fetchOwn';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('postOwn', () => {
	it('posts the body as JSON to the page route with the session cookie, and answers what it served', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ id: 'a', correlationId: 'a' }), { status: 201 }));
		vi.stubGlobal('fetch', fetchFn);
		expect(await postOwn('/accounts/x/account', { action: 'revoke-key' })).toEqual({ id: 'a', correlationId: 'a' });
		const [path, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(path).toBe('/accounts/x/account');
		expect(init).toMatchObject({ method: 'POST', credentials: 'include', body: JSON.stringify({ action: 'revoke-key' }) });
		expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
	});

	it("throws the route's own words with its status when it refuses, and its own when it says nothing", async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Node: no node of this account with this name.' }), { status: 400 })));
		await expect(postOwn('/p', {})).rejects.toEqual(new OwnFetchError(400, 'Node: no node of this account with this name.'));
		vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })));
		await expect(postOwn('/p', {})).rejects.toMatchObject({ status: 502, message: 'HTTP 502' });
	});
});
