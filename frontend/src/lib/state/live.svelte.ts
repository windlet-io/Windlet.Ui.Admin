import type { CloudEventEnvelope } from '#lib/apiTypes.js';
import { applyAdminEvent, freshFleetLive, type FleetLive } from '#lib/adminEvents.js';
import { createSseParser, toEnvelope } from '#lib/sse.js';
import { reportStreamLost, reportStreamRestored } from './connectivity.svelte';
import { recheckSession, session } from './session.svelte';

const DEFAULT_RETRY_MS = 3000;
const MAX_RETRY_MS = 60_000;
const STREAM_PATH = '/fleet/events';

class Live {
	fleet = $state.raw<FleetLive>(freshFleetLive());
	opened = $state(0);
}

export const live = new Live();

let controller: AbortController | null = null;
let lastEventId: string | null = null;

export function receive(envelope: CloudEventEnvelope): void {
	const next = applyAdminEvent(live.fleet, envelope);
	if (next !== live.fleet) live.fleet = next;
}

export function retryDelay(retryMs: number, failures: number): number {
	return Math.min(MAX_RETRY_MS, retryMs * 2 ** Math.min(failures, 10));
}

export function wait(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		const done = () => {
			clearTimeout(timer);
			signal.removeEventListener('abort', done);
			resolve();
		};
		const timer = setTimeout(done, ms);
		signal.addEventListener('abort', done, { once: true });
	});
}

async function sessionGone(): Promise<boolean> {
	await recheckSession();
	return session.expired;
}

async function run(signal: AbortSignal): Promise<void> {
	let retry = DEFAULT_RETRY_MS;
	let failures = 0;
	while (!signal.aborted) {
		try {
			const headers: Record<string, string> = { Accept: 'text/event-stream' };
			if (lastEventId) headers['Last-Event-ID'] = lastEventId;
			const res = await fetch(STREAM_PATH, { headers, cache: 'no-store', credentials: 'include', signal });
			if (res.status === 401 && (await sessionGone())) return;
			if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				reportStreamRestored();
				failures = 0;
				live.opened += 1;
				const parser = createSseParser();
				const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
				for (;;) {
					const { value, done } = await reader.read();
					if (done) break;
					for (const frame of parser.push(value)) {
						if (frame.id !== null) lastEventId = frame.id;
						const envelope = toEnvelope(frame);
						if (envelope) receive(envelope);
					}
					retry = parser.retry ?? retry;
				}
			}
		} catch (err) {
			if (signal.aborted) return;
			console.error('[live] the event stream failed', err);
		}
		if (signal.aborted) return;
		reportStreamLost();
		await wait(retryDelay(retry, failures), signal);
		failures += 1;
	}
}

export function connectLive(): void {
	if (typeof window === 'undefined' || controller) return;
	const mine = new AbortController();
	controller = mine;
	void run(mine.signal).finally(() => {
		if (controller === mine) controller = null;
	});
}

export function disconnectLive(): void {
	controller?.abort();
	controller = null;
	lastEventId = null;
	live.fleet = freshFleetLive(live.fleet.seq);
}
