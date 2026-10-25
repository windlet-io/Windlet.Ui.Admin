import type { CloudEventEnvelope } from '#lib/apiTypes.js';
import { applyAdminEvent, freshFleetLive, type FleetLive } from '#lib/adminEvents.js';
import { createSseParser, toEnvelope } from '#lib/sse.js';
import { reportStreamLost, reportStreamRestored } from './connectivity.svelte';
import { recheckSession } from './session.svelte';

const DEFAULT_RETRY_MS = 3000;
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

function wait(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve) => {
		const timer = setTimeout(resolve, ms);
		signal.addEventListener(
			'abort',
			() => {
				clearTimeout(timer);
				resolve();
			},
			{ once: true }
		);
	});
}

async function run(signal: AbortSignal): Promise<void> {
	let retry = DEFAULT_RETRY_MS;
	while (!signal.aborted) {
		try {
			const headers: Record<string, string> = { Accept: 'text/event-stream' };
			if (lastEventId) headers['Last-Event-ID'] = lastEventId;
			const res = await fetch(STREAM_PATH, { headers, cache: 'no-store', credentials: 'include', signal });
			if (res.status === 401) {
				void recheckSession();
				return;
			}
			if (res.status === 403) return;
			if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				reportStreamRestored();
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
		await wait(retry, signal);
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
