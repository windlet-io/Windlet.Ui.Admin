import type { CloudEventEnvelope } from './apiTypes';

export interface SseFrame {
	id: string | null;
	event: string;
	data: string;
}

export interface SseParser {
	push(chunk: string): SseFrame[];
	readonly retry: number | null;
}

export function createSseParser(): SseParser {
	let buffer = '';
	let started = false;
	let data: string[] = [];
	let event = '';
	let id: string | null = null;
	let retry: number | null = null;

	const line = (text: string, out: SseFrame[]) => {
		if (text === '') {
			if (data.length > 0) out.push({ id, event: event || 'message', data: data.join('\n') });
			data = [];
			event = '';
			id = null;
			return;
		}
		if (text.startsWith(':')) return;
		const colon = text.indexOf(':');
		const field = colon === -1 ? text : text.slice(0, colon);
		let value = colon === -1 ? '' : text.slice(colon + 1);
		if (value.startsWith(' ')) value = value.slice(1);
		if (field === 'data') data.push(value);
		else if (field === 'event') event = value;
		else if (field === 'id' && !value.includes('\0')) id = value;
		else if (field === 'retry' && /^\d+$/.test(value)) retry = Number(value);
	};

	return {
		push(chunk: string): SseFrame[] {
			buffer += chunk;
			if (!started && buffer.length > 0) {
				started = true;
				if (buffer.charCodeAt(0) === 0xfeff) buffer = buffer.slice(1);
			}
			const out: SseFrame[] = [];
			let from = 0;
			for (let i = 0; i < buffer.length; i++) {
				const c = buffer[i];
				if (c === '\n') {
					line(buffer.slice(from, i), out);
					from = i + 1;
				} else if (c === '\r') {
					if (i + 1 === buffer.length) break;
					line(buffer.slice(from, i), out);
					if (buffer[i + 1] === '\n') i++;
					from = i + 1;
				}
			}
			buffer = buffer.slice(from);
			return out;
		},
		get retry() {
			return retry;
		}
	};
}

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function toEnvelope(frame: SseFrame): CloudEventEnvelope | null {
	let body: unknown;
	try {
		body = JSON.parse(frame.data);
	} catch {
		return null;
	}
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const o = body as Record<string, unknown>;
	const type = text(o.type);
	const id = text(o.id) ?? text(frame.id);
	const time = text(o.time);
	if (!type || !id || !time) return null;
	const data = o.data && typeof o.data === 'object' && !Array.isArray(o.data) ? (o.data as Record<string, unknown>) : {};
	const envelope: CloudEventEnvelope = { id, type, time, data };
	const source = text(o.source);
	const subject = text(o.subject);
	const correlationid = text(o.correlationid);
	if (source) envelope.source = source;
	if (subject) envelope.subject = subject;
	if (correlationid) envelope.correlationid = correlationid;
	return envelope;
}

export interface Telemetry {
	type: string;
	time: string;
	data: Record<string, unknown>;
}

export function toTelemetry(frame: SseFrame): Telemetry | null {
	if (frame.id !== null) return null;
	let body: unknown;
	try {
		body = JSON.parse(frame.data);
	} catch {
		return null;
	}
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const o = body as Record<string, unknown>;
	const type = text(o.type);
	const time = text(o.time);
	if (!type || !time || text(o.id)) return null;
	const data = o.data && typeof o.data === 'object' && !Array.isArray(o.data) ? (o.data as Record<string, unknown>) : {};
	return { type, time, data };
}

export function formatSseFrame(envelope: CloudEventEnvelope): string {
	return `id: ${envelope.id}\nevent: ${envelope.type}\ndata: ${JSON.stringify({ specversion: '1.0', ...envelope })}\n\n`;
}
