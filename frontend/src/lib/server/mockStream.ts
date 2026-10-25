import { buildTimeline } from '#lib/mockTimeline.js';
import { formatSseFrame } from '#lib/sse.js';
import { MOCK_T0 } from './mockWorld';

const RETRY_MS = 3000;
const KEEPALIVE_MS = 15_000;

export function mockEventStream(lastEventId: string | null, signal: AbortSignal, t0 = MOCK_T0, now = Date.now()): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const elapsed = now - t0;
	const after = lastEventId === null ? null : Math.max(0, Number.parseInt(lastEventId, 10) || 0);
	const pending = buildTimeline(t0).filter((step) => (after === null ? step.at > elapsed : Number(step.event.id) > after));
	const timers: ReturnType<typeof setTimeout>[] = [];
	let keepalive: ReturnType<typeof setInterval> | null = null;
	const stop = () => {
		timers.forEach(clearTimeout);
		if (keepalive) clearInterval(keepalive);
		keepalive = null;
	};
	return new ReadableStream<Uint8Array>({
		start(controller) {
			const send = (text: string) => {
				try {
					controller.enqueue(encoder.encode(text));
				} catch {
					stop();
				}
			};
			send(`retry: ${RETRY_MS}\n\n`);
			for (const step of pending) timers.push(setTimeout(() => send(formatSseFrame(step.event)), Math.max(0, step.at - elapsed)));
			keepalive = setInterval(() => send(': keepalive\n\n'), KEEPALIVE_MS);
			signal.addEventListener('abort', () => {
				stop();
				try {
					controller.close();
				} catch {
					return;
				}
			});
		},
		cancel() {
			stop();
		}
	});
}
