import { buildTimeline } from '#lib/mockTimeline.js';
import { formatSseFrame } from '#lib/sse.js';

const RETRY_MS = 3000;
const KEEPALIVE_MS = 15_000;

export function mockEventStream(lastEventId: string | null, signal: AbortSignal): ReadableStream<Uint8Array> {
	const encoder = new TextEncoder();
	const timeline = buildTimeline(Date.now());
	const after = Math.max(0, Number.parseInt(lastEventId ?? '', 10) || 0);
	const base = timeline[after - 1]?.at ?? 0;
	const pending = timeline.slice(after);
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
			for (const step of pending) timers.push(setTimeout(() => send(formatSseFrame(step.event)), Math.max(0, step.at - base)));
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
