export const NODE_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;

export const ORDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;

export function isNodeName(value: unknown): value is string {
	return typeof value === 'string' && NODE_NAME_PATTERN.test(value);
}

export function isOrderId(value: unknown): value is string {
	return typeof value === 'string' && ORDER_ID_PATTERN.test(value);
}
