import type { RequestEvent } from '@sveltejs/kit';
import type { FleetNodeDetail, FleetNodes } from '#lib/apiTypes.js';
import { isNodeId } from '#lib/ids.js';
import { mockFleetNode, mockFleetNodes } from './mockData';
import { proxyRead } from './proxy';
import { json } from './utils';

export function readFleet(event: RequestEvent): Promise<Response> {
	return proxyRead<FleetNodes>(event, { query: 'get-fleet', mock: () => mockFleetNodes() });
}

export function readFleetNode(event: RequestEvent): Promise<Response> {
	const node = event.params.node;
	if (!isNodeId(node)) return Promise.resolve(json({ error: 'Not found.' }, 404));
	return proxyRead<FleetNodeDetail>(event, { query: 'get-fleet-node', params: { node }, mock: () => mockFleetNode(node) });
}
