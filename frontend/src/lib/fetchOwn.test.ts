import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchOwn, OwnFetchError } from './fetchOwn';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('fetchOwn', () => {
	it('asks the page route for JSON with the session cookie and no cache, and answers what it served', async () => {
		const fetchFn = vi.fn(async () => new Response(JSON.stringify({ nodes: [] }), { status: 200 }));
		vi.stubGlobal('fetch', fetchFn);
		expect(await fetchOwn('/fleet')).toEqual({ nodes: [] });
		const [path, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
		expect(path).toBe('/fleet');
		expect(init).toMatchObject({ cache: 'no-store', credentials: 'include' });
		expect(new Headers(init.headers).get('Accept')).toBe('application/json');
	});

	it("throws the route's own words with its status when it refuses, and its own when it says nothing", async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: "This sign-in is not an administrator's. Sign in with an administrator's account." }), { status: 403 })));
		await expect(fetchOwn('/fleet')).rejects.toEqual(new OwnFetchError(403, "This sign-in is not an administrator's. Sign in with an administrator's account."));
		vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 502 })));
		await expect(fetchOwn('/fleet')).rejects.toMatchObject({ status: 502, message: 'HTTP 502' });
	});
});
