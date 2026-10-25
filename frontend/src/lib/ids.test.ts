import { describe, expect, it } from 'vitest';
import { isNodeId } from './ids';

describe('ids', () => {
	it("takes a node id as the market's token for a node, never a name", () => {
		expect(isNodeId('00000000-0000-4000-8000-0000000001a1')).toBe(true);
		expect(isNodeId('fleet-a100-1')).toBe(true);
		expect(isNodeId('')).toBe(false);
		expect(isNodeId('../etc')).toBe(false);
		expect(isNodeId('a/b')).toBe(false);
		expect(isNodeId('a'.repeat(65))).toBe(false);
		expect(isNodeId(undefined)).toBe(false);
	});
});
