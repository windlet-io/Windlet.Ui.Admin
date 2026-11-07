import type { CloudEventEnvelope } from '#lib/apiTypes.js';
import { applyAdminEvent, freshFleetLive, READINGS_TYPE, readingsOf, type FleetLive, type NodeReadings } from '#lib/adminEvents.js';
import { keptRecent, PLATFORM_LOGS_TYPE, platformLogsOf, type PlatformLogs, type Told } from '#lib/liveLogs.js';
import { createSseParser, toEnvelope, toTelemetry, type Telemetry } from '#lib/sse.js';
import { reportStreamLost, reportStreamRestored } from './connectivity.svelte';
import { recheckSession, session } from './session.svelte';

const DEFAULT_RETRY_MS = 3000;
const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 60_000;
const STEADY_MS = 10_000;

export const timing = { minRetryMs: MIN_RETRY_MS, steadyMs: STEADY_MS };
const STREAM_PATH = '/fleet/events';

class Live {
	fleet = $state.raw<FleetLive>(freshFleetLive());
	readings = $state.raw<Record<string, NodeReadings>>({});
	opened = $state(0);
}

type PlatformLogsListener = (told: PlatformLogs) => void;

export const live = new Live();

let controller: AbortController | null = null;
let lastEventId: string | null = null;
const platformLogsListeners = new Set<PlatformLogsListener>();
let recentPlatformLogs: Told[] = [];

/** Hears the platform's new log lines as the admin stream tells them; the returned function stops it. */
export function onPlatformLogs(listener: PlatformLogsListener): () => void {
	platformLogsListeners.add(listener);
	return () => platformLogsListeners.delete(listener);
}

/** The lines told in the last minute, to fold into a read the log store answered before it held them. */
export function toldPlatformLogs(): Told[] {
	return recentPlatformLogs;
}

export function receive(envelope: CloudEventEnvelope): void {
	const next = applyAdminEvent(live.fleet, envelope);
	if (next !== live.fleet) live.fleet = next;
}

export function hear(telemetry: Telemetry): void {
	if (telemetry.type === PLATFORM_LOGS_TYPE) {
		const told = platformLogsOf(telemetry.data);
		if (!told) return;
		if (told.lines.length > 0) recentPlatformLogs = keptRecent(recentPlatformLogs, { at: Date.now(), lines: told.lines });
		for (const listener of platformLogsListeners) listener(told);
		return;
	}
	if (telemetry.type !== READINGS_TYPE) return;
	const readings = readingsOf(telemetry.data);
	if (readings) live.readings = { ...live.readings, [readings.node_id]: readings };
}

export function retryDelay(retryMs: number, failures: number, minMs = MIN_RETRY_MS): number {
	return Math.min(MAX_RETRY_MS, Math.max(minMs, retryMs) * 2 ** Math.min(failures, 10));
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
		let steady = false;
		try {
			const headers: Record<string, string> = { Accept: 'text/event-stream' };
			if (lastEventId) headers['Last-Event-ID'] = lastEventId;
			const res = await fetch(STREAM_PATH, { headers, cache: 'no-store', credentials: 'include', signal });
			if (res.status === 401 && (await sessionGone())) return;
			if (res.ok && res.body && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
				reportStreamRestored();
				live.opened += 1;
				const openedAt = Date.now();
				try {
					const parser = createSseParser();
					const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
					for (;;) {
						const { value, done } = await reader.read();
						if (done) break;
						for (const frame of parser.push(value)) {
							if (frame.id !== null) lastEventId = frame.id;
							const envelope = toEnvelope(frame);
							const telemetry = envelope ? null : toTelemetry(frame);
							if (envelope) receive(envelope);
							else if (telemetry) hear(telemetry);
						}
						retry = parser.retry ?? retry;
					}
				} finally {
					steady = Date.now() - openedAt >= timing.steadyMs;
				}
			}
		} catch (err) {
			if (signal.aborted) return;
			console.error('[live] the event stream failed', err);
		}
		if (signal.aborted) return;
		reportStreamLost();
		if (steady) failures = 0;
		await wait(retryDelay(retry, failures, timing.minRetryMs), signal);
		if (!steady) failures += 1;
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
	live.readings = {};
	recentPlatformLogs = [];
}
