import { describe, expect, it } from 'vitest';
import { nodeNames, rememberNodeNames } from './names.svelte';

describe('rememberNodeNames', () => {
	it('keeps the name of each node by its id, and a rename wins', () => {
		rememberNodeNames([{ node_id: 'n1', name: 'fleet-a100-1' }, { node_id: 'n2', name: 'host-4090-1' }]);
		rememberNodeNames([{ node_id: 'n2', name: 'host-4090-2' }]);
		expect(nodeNames.byId).toMatchObject({ n1: 'fleet-a100-1', n2: 'host-4090-2' });
	});

	it('does not replace what it holds when nothing changed', () => {
		rememberNodeNames([{ node_id: 'n3', name: 'fleet-5090-1' }]);
		const held = nodeNames.byId;
		rememberNodeNames([{ node_id: 'n3', name: 'fleet-5090-1' }]);
		expect(nodeNames.byId).toBe(held);
	});
});
