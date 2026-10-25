import { describe, expect, it } from 'vitest';
import { isNodeName, isOrderId } from './ids';

describe('ids', () => {
	it('takes a node name in the protocol name shape', () => {
		expect(isNodeName('node-a1')).toBe(true);
		expect(isNodeName('verda-a6000-1')).toBe(true);
		expect(isNodeName('Node-A1')).toBe(false);
		expect(isNodeName('-node')).toBe(false);
		expect(isNodeName('../etc')).toBe(false);
	});

	it('takes an order id as a token of the backend', () => {
		expect(isOrderId('0f3c1a9e-1111-4222-8333-444455556666')).toBe(true);
		expect(isOrderId('')).toBe(false);
		expect(isOrderId('../etc')).toBe(false);
		expect(isOrderId('a'.repeat(65))).toBe(false);
	});
});
