import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSseParser, toEnvelope } from '#lib/sse.js';
import { buildTimeline } from '#lib/mockTimeline.js';
import { mockEventStream } from './mockStream';

const T0 = Date.parse('2026-10-26T12:00:00Z');
const at = (seconds: number) => T0 + seconds * 1000;

async function readFor(stream: ReadableStream<Uint8Array>, ms: number) {
	const reader = stream.getReader();
	const decoder = new TextDecoder();
	const parser = createSseParser();
	const frames: ReturnType<typeof parser.push> = [];
	const pump = (async () => {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) return;
			frames.push(...parser.push(decoder.decode(value, { stream: true })));
		}
	})();
	await vi.advanceTimersByTimeAsync(ms);
	return { frames, parser, pump };
}

const timeline = buildTimeline(T0);

describe('mockEventStream', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('tells a new connection only what happens after it, as CloudEvent frames, with a retry', async () => {
		const abort = new AbortController();
		const { frames, parser, pump } = await readFor(mockEventStream(null, abort.signal, T0, at(20)), 120_000);
		abort.abort();
		await pump;
		expect(parser.retry).toBe(3000);
		expect(frames.map((f) => toEnvelope(f)?.type)).toEqual(timeline.filter((s) => s.at > 20_000).map((s) => s.event.type));
	});

	it('tells a connection from the start the whole script', async () => {
		const abort = new AbortController();
		const { frames, pump } = await readFor(mockEventStream(null, abort.signal, T0, at(-1)), 120_000);
		abort.abort();
		await pump;
		expect(frames.map((f) => f.id)).toEqual(timeline.map((s) => s.event.id));
	});

	it('resumes after the Last-Event-ID it is given, telling at once what came due while it was away', async () => {
		const abort = new AbortController();
		const missed = timeline.filter((s) => s.at <= 30_000 && Number(s.event.id) > 5).length;
		const { frames, pump } = await readFor(mockEventStream('5', abort.signal, T0, at(30)), 0);
		expect(frames.map((f) => f.id)).toEqual(timeline.slice(5, 5 + missed).map((s) => s.event.id));
		abort.abort();
		await pump;
		const rest = await readFor(mockEventStream('5', new AbortController().signal, T0, at(30)), 120_000);
		expect(rest.frames.map((f) => f.id)).toEqual(timeline.slice(5).map((s) => s.event.id));
	});
});
