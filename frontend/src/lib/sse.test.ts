import { describe, expect, it } from 'vitest';
import type { CloudEventEnvelope } from './apiTypes';
import { createSseParser, formatSseFrame, toEnvelope, toTelemetry, type SseFrame } from './sse';

const frame = (data: string, id: string | null = null, event = 'message'): SseFrame => ({ id, event, data });

describe('createSseParser', () => {
	it('emits a frame on a blank line, joining data lines with newlines', () => {
		const p = createSseParser();
		expect(p.push('id: 7\nevent: JobQueued\ndata: {"a":\ndata: 1}\n\n')).toEqual([{ id: '7', event: 'JobQueued', data: '{"a":\n1}' }]);
	});

	it('reads LF, CRLF and CR line endings alike', () => {
		const p = createSseParser();
		expect(p.push('data: a\r\n\r\ndata: b\r\rdata: c\n\n')).toEqual([frame('a'), frame('b'), frame('c')]);
	});

	it('holds a partial line, and a CR that may be half a CRLF, until the next chunk', () => {
		const p = createSseParser();
		expect(p.push('da')).toEqual([]);
		expect(p.push('ta: x\r')).toEqual([]);
		expect(p.push('\n\r')).toEqual([]);
		expect(p.push('\n')).toEqual([frame('x')]);
	});

	it('skips comments, unknown fields and blocks with no data', () => {
		const p = createSseParser();
		expect(p.push(': keepalive\n\nfoo: bar\nevent: x\n\ndata\n\n')).toEqual([frame('')]);
	});

	it('takes one leading space off a value and keeps the rest', () => {
		const p = createSseParser();
		expect(p.push('data:  two\ndata:none\n\n')).toEqual([frame(' two\nnone')]);
	});

	it('remembers the last valid retry and drops an id with a NUL', () => {
		const p = createSseParser();
		expect(p.retry).toBeNull();
		p.push('retry: 2500\n\nretry: soon\n\n');
		expect(p.retry).toBe(2500);
		expect(p.push('id: a\0b\ndata: x\n\n')).toEqual([frame('x')]);
	});

	it('strips a byte order mark at the start of the stream', () => {
		const p = createSseParser();
		expect(p.push('﻿data: x\n\n')).toEqual([frame('x')]);
	});
});

describe('toEnvelope', () => {
	const event = { specversion: '1.0', id: 'e-1', type: 'JobQueued', time: '2026-10-22T10:00:00.000Z', source: 'windlet', correlationid: 'c-1', data: { job: 'o-1' } };

	it('reads a structured CloudEvent', () => {
		expect(toEnvelope(frame(JSON.stringify(event)))).toEqual({
			id: 'e-1',
			type: 'JobQueued',
			time: '2026-10-22T10:00:00.000Z',
			source: 'windlet',
			correlationid: 'c-1',
			data: { job: 'o-1' }
		});
	});

	it('falls back to the frame id and to empty data', () => {
		const { id: _id, data: _data, ...rest } = event;
		expect(toEnvelope(frame(JSON.stringify(rest), 'f-9'))).toMatchObject({ id: 'f-9', data: {} });
	});

	it('drops what is not a CloudEvent', () => {
		expect(toEnvelope(frame('not json'))).toBeNull();
		expect(toEnvelope(frame('[1,2]'))).toBeNull();
		expect(toEnvelope(frame(JSON.stringify({ ...event, type: '' })))).toBeNull();
		expect(toEnvelope(frame(JSON.stringify({ ...event, time: undefined })))).toBeNull();
		expect(toEnvelope(frame(JSON.stringify({ ...event, id: undefined })))).toBeNull();
	});
});

describe('toTelemetry', () => {
	const readings = { specversion: '1.0', source: 'io.windlet.platform', type: 'NodeReadings', time: '2026-10-29T10:05:00Z', data: { node_id: 'n1', devices: [] } };

	it('reads an event with no id as telemetry, its type, time and data', () => {
		expect(toTelemetry(frame(JSON.stringify(readings)))).toEqual({ type: 'NodeReadings', time: '2026-10-29T10:05:00Z', data: readings.data });
	});

	it('leaves a fact, one with an id in its frame or its body, to toEnvelope', () => {
		expect(toTelemetry(frame(JSON.stringify(readings), '41'))).toBeNull();
		expect(toTelemetry(frame(JSON.stringify({ ...readings, id: '41' })))).toBeNull();
		expect(toEnvelope(frame(JSON.stringify(readings)))).toBeNull();
	});

	it('refuses what does not read', () => {
		expect(toTelemetry(frame('not json'))).toBeNull();
		expect(toTelemetry(frame('[]'))).toBeNull();
		expect(toTelemetry(frame(JSON.stringify({ type: 'NodeReadings' })))).toBeNull();
	});
});

describe('formatSseFrame', () => {
	it('round-trips through the parser and toEnvelope', () => {
		const envelope: CloudEventEnvelope = { id: '3', type: 'NodeStateChanged', time: '2026-10-22T10:00:03.000Z', data: { node: 'node-a1', state: 'up' } };
		const [f] = createSseParser().push(formatSseFrame(envelope));
		expect(f).toMatchObject({ id: '3', event: 'NodeStateChanged' });
		expect(toEnvelope(f!)).toEqual(envelope);
	});
});
