import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => ({ recheck: 0, expired: false }));

vi.mock('./session.svelte', () => ({
	session: {
		get expired() {
			return calls.expired;
		}
	},
	recheckSession: () => {
		calls.recheck += 1;
		return Promise.resolve();
	}
}));

const { connectLive, disconnectLive, live, onPlatformLogs, retryDelay, timing, toldPlatformLogs, wait } = await import('./live.svelte');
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

const held = () =>
	Promise.resolve(
		new Response(
			new ReadableStream<Uint8Array>({
				start(c) {
					c.enqueue(new TextEncoder().encode('retry: 1\n\n'));
				}
			}),
			{ status: 200, headers: { 'Content-Type': 'text/event-stream' } }
		)
	);

const forever = () => new Promise<Response>(() => {});

function serving(answers: (() => Promise<Response>)[]) {
	const fetch = vi.fn((_url: string, _init?: RequestInit) => answers[fetch.mock.calls.length - 1]!());
	vi.stubGlobal('window', {});
	vi.stubGlobal('fetch', fetch);
	return fetch;
}

beforeEach(() => {
	calls.recheck = 0;
	calls.expired = false;
	timing.minRetryMs = 1;
	reportStreamRestored();
});

afterEach(() => {
	disconnectLive();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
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
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(6), { timeout: 1000 });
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

	it('keeps the latest readings each node told, with no id, and lets them go on a disconnect', async () => {
		const reading = (node: string, at: string) => `data: ${JSON.stringify({ specversion: '1.0', type: 'NodeReadings', time: at, data: { node_id: node, devices: [], observed_at: at } })}

`;
		const fetch = serving([() => Promise.resolve(stream(`retry: 1

${reading('n1', '2026-10-29T10:00:00Z')}${reading('n2', '2026-10-29T10:00:00Z')}${reading('n1', '2026-10-29T10:00:01Z')}`)), forever]);
		const before = live.fleet.seq;
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2), { timeout: 200 });
		expect(Object.keys(live.readings)).toEqual(['n1', 'n2']);
		expect(live.readings.n1?.observed_at).toBe('2026-10-29T10:00:01Z');
		expect(live.fleet.seq).toBe(before);
		expect(new Headers((fetch.mock.calls[1]![1] as RequestInit).headers).get('Last-Event-ID')).toBeNull();
		disconnectLive();
		expect(live.readings).toEqual({});
	});

	it('tells the platform log lines to whoever listens, keeps the last minute of them, and lets them go on a disconnect', async () => {
		const told = (data: unknown) => `data: ${JSON.stringify({ specversion: '1.0', type: 'PlatformLogs', time: '2026-11-07T18:00:00Z', data })}

`;
		const line = { at: '2026-11-07T18:00:00.25Z', service: 'windlet-market', level: 'Error', correlationId: 'job-1', commandType: null, message: 'placement failed', errorType: null, errorMessage: null, stackTrace: null, logger: 'Placement', pod: null, node: null, image: null };
		const heard: { lines: number; missed: boolean }[] = [];
		const stop = onPlatformLogs((t) => heard.push({ lines: t.lines.length, missed: t.missed }));
		const fetch = serving([() => Promise.resolve(stream(`retry: 1

${told({ lines: [line, { at: 'not a time', service: 's', level: 'Information', message: 'x' }] })}${told({ lines: [], missed: true })}${told({ lines: 'no' })}`)), forever]);
		const before = live.fleet.seq;
		connectLive();
		await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2), { timeout: 200 });
		expect(heard).toEqual([{ lines: 1, missed: false }, { lines: 0, missed: true }]);
		expect(toldPlatformLogs().flatMap((t) => t.lines)).toEqual([line]);
		expect(live.fleet.seq).toBe(before);
		stop();
		disconnectLive();
		expect(toldPlatformLogs()).toEqual([]);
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

	it('reports the stream lost on a 403 and tries again with a longer wait each time, up to a cap', async () => {
		vi.useFakeTimers();
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 403 })), () => Promise.resolve(new Response(null, { status: 403 })), () => Promise.resolve(new Response(null, { status: 403 })), forever]);
		connectLive();
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(connectivity.stream).toBe(true);
		await vi.advanceTimersByTimeAsync(2999);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(5999);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(3);
		expect(calls.recheck).toBe(0);
	});

	it('on a 401 with the session still good, reports the stream lost and keeps trying', async () => {
		vi.useFakeTimers();
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 401 })), held, forever]);
		const before = live.opened;
		connectLive();
		await vi.advanceTimersByTimeAsync(0);
		expect(calls.recheck).toBe(1);
		expect(connectivity.stream).toBe(true);
		await vi.advanceTimersByTimeAsync(3000);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(live.opened).toBe(before + 1);
		expect(connectivity.stream).toBe(false);
	});

	it('on a 401 with the session gone, stops and reports no loss, so signing in is what starts it again', async () => {
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 401 })), forever]);
		calls.expired = true;
		connectLive();
		await vi.waitFor(() => expect(calls.recheck).toBe(1));
		await new Promise((r) => setTimeout(r, 30));
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(connectivity.stream).toBe(false);
	});

	it('can be connected again once a gone session stopped it', async () => {
		const fetch = serving([() => Promise.resolve(new Response(null, { status: 401 })), () => Promise.resolve(stream('retry: 1\n\n')), forever]);
		calls.expired = true;
		connectLive();
		await vi.waitFor(() => expect(calls.recheck).toBe(1));
		await new Promise((r) => setTimeout(r, 10));
		calls.expired = false;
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

describe('the wait between attempts', () => {
	const closing = () => stream('retry: 1\n\n');

	it('is never below a second whatever the server says, and a stream that closes at once does not reset the failures', async () => {
		vi.useFakeTimers();
		timing.minRetryMs = 1000;
		const fetch = serving([() => Promise.resolve(closing()), () => Promise.resolve(closing()), () => Promise.resolve(closing()), forever]);
		connectLive();
		await vi.advanceTimersByTimeAsync(0);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(999);
		expect(fetch).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1999);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it('does not forget its failures for a stream that sent an event and closed, and backs off', async () => {
		vi.useFakeTimers();
		timing.minRetryMs = 1000;
		const speaks = (id: string) => () => Promise.resolve(stream(`retry: 1\n\n${state(id)}`));
		const fetch = serving([speaks('1'), speaks('2'), speaks('3'), forever]);
		connectLive();
		await vi.advanceTimersByTimeAsync(0);
		await vi.advanceTimersByTimeAsync(1000);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1999);
		expect(fetch).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(3);
	});

	it('waits the base, not twice it, for the first failure after a stream that stayed open', async () => {
		vi.useFakeTimers();
		timing.minRetryMs = 1000;
		let close!: () => void;
		const held = () =>
			Promise.resolve(
				new Response(
					new ReadableStream<Uint8Array>({
						start(c) {
							c.enqueue(new TextEncoder().encode('retry: 1\n\n'));
							close = () => c.close();
						}
					}),
					{ status: 200, headers: { 'Content-Type': 'text/event-stream' } }
				)
			);
		const refused = () => Promise.resolve(new Response(null, { status: 403 }));
		const fetch = serving([closing, closing, held, refused, refused, forever].map((f) => () => Promise.resolve(f())));
		connectLive();
		await vi.advanceTimersByTimeAsync(3000);
		expect(fetch).toHaveBeenCalledTimes(3);
		await vi.advanceTimersByTimeAsync(10_000);
		close();
		await vi.advanceTimersByTimeAsync(999);
		expect(fetch).toHaveBeenCalledTimes(3);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(4);
		await vi.advanceTimersByTimeAsync(999);
		expect(fetch).toHaveBeenCalledTimes(4);
		await vi.advanceTimersByTimeAsync(1);
		expect(fetch).toHaveBeenCalledTimes(5);
	});
});

describe('retryDelay', () => {
	it('doubles the wait with each failure in a row and never passes a minute', () => {
		expect([0, 1, 2, 3].map((n) => retryDelay(3000, n))).toEqual([3000, 6000, 12_000, 24_000]);
		expect(retryDelay(3000, 5)).toBe(60_000);
		expect(retryDelay(3000, 500)).toBe(60_000);
	});

	it('takes the floor when the server asks for less, and the server when it asks for more', () => {
		expect(retryDelay(1, 0)).toBe(1000);
		expect(retryDelay(0, 0)).toBe(1000);
		expect(retryDelay(1, 2)).toBe(4000);
		expect(retryDelay(5000, 0)).toBe(5000);
	});
});

describe('wait', () => {
	it('lets go of its abort listener when the timer fires, and of its timer when aborted', async () => {
		vi.useFakeTimers();
		const signal = new AbortController().signal;
		const removed = vi.spyOn(signal, 'removeEventListener');
		const added = vi.spyOn(signal, 'addEventListener');
		const done = wait(100, signal);
		await vi.advanceTimersByTimeAsync(100);
		await done;
		expect(added).toHaveBeenCalledTimes(1);
		expect(removed).toHaveBeenCalledWith('abort', added.mock.calls[0]![1]);
		const controller = new AbortController();
		const aborted = wait(60_000, controller.signal);
		controller.abort();
		await aborted;
		expect(vi.getTimerCount()).toBe(0);
	});
});
