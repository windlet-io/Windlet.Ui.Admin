import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSseParser, toEnvelope } from '#lib/sse.js';
import { buildTimeline } from '#lib/mockTimeline.js';
import { mockEventStream } from './mockStream';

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

describe('mockEventStream', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it('replays the whole timeline as CloudEvent frames, with a retry', async () => {
		const abort = new AbortController();
		const { frames, parser, pump } = await readFor(mockEventStream(null, abort.signal), 120_000);
		abort.abort();
		await pump;
		expect(parser.retry).toBe(3000);
		const types = frames.map(toEnvelope).map((e) => e?.type);
		expect(types).toEqual(buildTimeline(0).map((s) => s.event.type));
	});

	it('resumes after the Last-Event-ID it is given', async () => {
		const abort = new AbortController();
		const { frames, pump } = await readFor(mockEventStream('5', abort.signal), 120_000);
		abort.abort();
		await pump;
		expect(frames[0]?.id).toBe('6');
		expect(frames.map((f) => f.id)).toEqual(buildTimeline(0).slice(5).map((s) => s.event.id));
	});
});
