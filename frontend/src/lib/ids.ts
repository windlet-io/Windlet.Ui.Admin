export const NODE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;

export function isNodeId(value: unknown): value is string {
	return typeof value === 'string' && NODE_ID_PATTERN.test(value);
}
