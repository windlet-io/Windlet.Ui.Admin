import type { CloudEventEnvelope, Device, FleetNode } from './apiTypes';

export interface Stamp {
	id: string;
	time: string;
}

export type NodeReadingsEvent = Stamp & { type: 'NodeReadingsReported'; node_id: string; node: string; driver: string | null; devices: Device[]; observed_at: string };

export type ReadingsState = Record<string, NodeReadingsEvent & { seq: number }>;

export interface WithReadings {
	ids: ReadonlySet<string>;
	readings: ReadingsState;
	seq: number;
}

export const EMPTY_READINGS: ReadingsState = {};

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

function isDevice(v: unknown): v is Device {
	if (!v || typeof v !== 'object') return false;
	const d = v as Record<string, unknown>;
	return typeof d.id === 'string' && typeof d.name === 'string' && !!d.memory && typeof d.memory === 'object';
}

export function parseReadings(envelope: CloudEventEnvelope): NodeReadingsEvent | null {
	const d = envelope.data;
	const node_id = text(d.node_id);
	const node = text(d.node);
	const observed_at = text(d.observed_at);
	if (!node_id || !node || !observed_at || !Array.isArray(d.devices) || !d.devices.every(isDevice)) return null;
	return { id: envelope.id, time: envelope.time, type: 'NodeReadingsReported', node_id, node, driver: text(d.driver), devices: d.devices, observed_at };
}

export function applyReadings<S extends WithReadings>(state: S, event: NodeReadingsEvent, ids: ReadonlySet<string>): S {
	const held = state.readings[event.node_id];
	if (held && Date.parse(held.observed_at) > Date.parse(event.observed_at)) return { ...state, ids };
	const seq = state.seq + 1;
	return { ...state, ids, seq, readings: { ...state.readings, [event.node_id]: { ...event, seq } } };
}

export function hasReadingsSince(readings: ReadingsState, since: number): boolean {
	return Object.values(readings).some((r) => r.seq > since);
}

export function foldReadings(nodes: FleetNode[], readings: ReadingsState, since: number): FleetNode[] {
	return nodes.map((node) => {
		const reading = readings[node.node_id];
		return reading && reading.seq > since ? { ...node, driver: reading.driver, devices: reading.devices, observed_at: reading.observed_at } : node;
	});
}
