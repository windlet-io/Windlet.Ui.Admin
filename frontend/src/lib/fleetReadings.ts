import type { CloudEventEnvelope, Device, FleetNode } from './apiTypes';
import type { RecentIds } from './recentIds';

export interface Stamp {
	id: string;
	time: string;
}

export type NodeReadingsEvent = Stamp & { type: 'NodeReadingsReported'; node_id: string; node: string; driver: string | null; devices: Device[]; observed_at: string };

export type ReadingsState = Record<string, NodeReadingsEvent & { seq: number }>;

export interface WithReadings {
	ids: RecentIds;
	readings: ReadingsState;
	seq: number;
}

export const EMPTY_READINGS: ReadingsState = {};

const text = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function isDevice(v: unknown): v is Device {
	if (!v || typeof v !== 'object') return false;
	const d = v as Record<string, unknown>;
	if (typeof d.id !== 'string' || typeof d.name !== 'string') return false;
	const memory = d.memory as Record<string, unknown> | null;
	if (!memory || typeof memory !== 'object' || !isNumber(memory.total_bytes) || !isNumber(memory.free_bytes)) return false;
	return Array.isArray(d.compute) && d.compute.every((c) => !!c && typeof c === 'object' && typeof (c as Record<string, unknown>).api === 'string');
}

export function parseReadings(envelope: CloudEventEnvelope): NodeReadingsEvent | null {
	const d = envelope.data;
	const node_id = text(d.node_id);
	const node = text(d.node);
	const observed_at = text(d.observed_at);
	if (!node_id || !node || !observed_at || !Array.isArray(d.devices) || !d.devices.every(isDevice)) return null;
	return { id: envelope.id, time: envelope.time, type: 'NodeReadingsReported', node_id, node, driver: text(d.driver), devices: d.devices, observed_at };
}

export function applyReadings<S extends WithReadings>(state: S, event: NodeReadingsEvent): S {
	const held = state.readings[event.node_id];
	if (held && Date.parse(held.observed_at) > Date.parse(event.observed_at)) return state;
	const seq = state.seq + 1;
	return { ...state, seq, readings: { ...state.readings, [event.node_id]: { ...event, seq } } };
}

export function hasReadingsSince(readings: ReadingsState, since: number): boolean {
	return Object.values(readings).some((r) => r.seq > since);
}

const later = (reading: string, held: string | null): boolean => held === null || Date.parse(reading) > Date.parse(held);

export function foldReadings(nodes: FleetNode[], readings: ReadingsState, since: number): FleetNode[] {
	return nodes.map((node) => {
		const reading = readings[node.node_id];
		return reading && reading.seq > since && later(reading.observed_at, node.observed_at)
			? { ...node, driver: reading.driver, devices: reading.devices, observed_at: reading.observed_at }
			: node;
	});
}
