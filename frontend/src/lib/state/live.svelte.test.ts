import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ recheck: 0 }));

vi.mock('./session.svelte', () => ({
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { connectLive, disconnectLive, live } = await import('./live.svelte');
const { connectivity, reportStreamRestored } = await import('./connectivity.svelte');
const { formatSseFrame } = await import('#lib/sse.js');

const state = (id: string, node = 'n1', value = 'up'): string =>
	formatSseFrame({ id, type: 'NodeStateChanged', time: '2026-10-26T10:00:00.000Z', data: { node_id: node, node: 'fleet-a100-1', state: value } });

function stream(text: string): Response {
	const body = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new TextEncoder().encode(text));
			controller.close();
		}
	});
	return new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
}

const forever = () => new Promise<Response>(() => {});

function serving(answers: (() => Promise<Response>)[]) {
	const fetch = vi.fn((_url: string, _init?: RequestInit) => answers[fetch.mock.calls.length - 1]!());
	vi.stubGlobal('window', {});
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

beforeEach(() => {
	calls.recheck = 0;
	reportStreamRestored();
});

afterEach(() => {
	disconnectLive();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('the live stream', () => {
	it('counts each open of the stream, not a failed or non-stream connection, and keeps the count when disconnected', async () => {
		const fetch = serving([
			() => Promise.resolve(stream('retry: 1\n\n')),
			() => Promise.reject(new TypeError('network down')),
			() => Promise.resolve(new Response('busy', { status: 503 })),
			() => Promise.resolve(new Response('<html>a captive portal</html>', { status: 200, headers: { 'Content-Type': 'text/html' } })),
			() => Promise.resolve(stream('')),
			forever
		]);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const before = live.opened;
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(6), { timeout: 200 });
		expect(live.opened).toBe(before + 2);
		expect(calls.recheck).toBe(0);
		disconnectLive();
		expect(live.opened).toBe(before + 2);
	});

	it('resumes after the last event it was given, and counts a redelivered id once', async () => {
		const fetch = serving([
			() => Promise.resolve(stream(`retry: 1\n\n${state('1', 'n1', 'up')}${state('2', 'n1', 'lost')}`)),
			() => Promise.resolve(stream(`${state('2', 'n1', 'lost')}${state('3', 'n2', 'up')}`)),
			forever
		]);
		const before = live.fleet.seq;
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(3), { timeout: 200 });
		const second = new Headers((fetch.mock.calls[1]![1] as RequestInit).headers);
		expect(second.get('Last-Event-ID')).toBe('2');
		expect(new Headers((fetch.mock.calls[0]![1] as RequestInit).headers).get('Last-Event-ID')).toBeNull();
		expect(live.fleet.facts.map((f) => f.seq)).toEqual([before + 1, before + 2, before + 3]);
		expect(live.fleet.seq).toBe(before + 3);
	});

	it('numbers on across a disconnect, which empties the facts and tells every page to read again', async () => {
		const fetch = serving([() => Promise.resolve(stream(`retry: 1\n\n${state('1')}${state('2', 'n2')}`)), forever, () => Promise.resolve(stream(`retry: 1\n\n${state('1', 'n3')}`)), forever]);
		const before = live.fleet.seq;
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2), { timeout: 200 });
		expect(live.fleet.seq).toBe(before + 2);
		disconnectLive();
		expect(live.fleet.facts).toEqual([]);
		expect(live.fleet.seq).toBe(before + 2);
		expect(live.fleet.trimmedSeq).toBe(before + 2);
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4), { timeout: 200 });
		expect(live.fleet.facts.map((f) => f.seq)).toEqual([before + 3]);
	});

	it('does not loop on a 403, and reports no loss of the stream', async () => {
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 403 })), forever]);
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
		await new Promise((r) => setTimeout(r, 30));
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(connectivity.stream).toBe(false);
		expect(calls.recheck).toBe(0);
	});

	it('checks the session once on a 401, stops, and reports no loss of the stream', async () => {
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 401 })), forever]);
		connectLive();
		await vi.waitFor(() => expect(calls.recheck).toBe(1));
		await new Promise((r) => setTimeout(r, 30));
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(connectivity.stream).toBe(false);
	});

	it('can be connected again once a refusal stopped it', async () => {
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 401 })), () => Promise.resolve(stream('retry: 1\n\n')), forever]);
		connectLive();
		await vi.waitFor(() => expect(calls.recheck).toBe(1));
		await new Promise((r) => setTimeout(r, 10));
		const before = live.opened;
		connectLive();
		await vi.waitFor(() => expect(live.opened).toBe(before + 1));
		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it('reports the stream lost when it fails', async () => {
		const fetch = serving([() => Promise.reject(new TypeError('network down')), forever]);
		vi.spyOn(console, 'error').mockImplementation(() => {});
		connectLive();
		await vi.waitFor(() => expect(connectivity.stream).toBe(true));
		expect(fetch).toHaveBeenCalledTimes(1);
	});
});
