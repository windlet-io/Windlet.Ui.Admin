import { describe, expect, it } from 'vitest';
import { RecentIds } from './recentIds';

describe('RecentIds', () => {
	it('remembers what it was told, and says so once more', () => {
		const ids = new RecentIds(3);
		ids.add('a');
		expect(ids.has('a')).toBe(true);
		expect(ids.has('b')).toBe(false);
		ids.add('a');
		expect(ids.size).toBe(1);
	});

	it('lets the oldest go once past its limit, and holds no more than the limit', () => {
		const ids = new RecentIds(3);
		for (const id of ['a', 'b', 'c', 'd', 'e']) ids.add(id);
		expect(ids.size).toBe(3);
		expect(['a', 'b', 'c', 'd', 'e'].filter((id) => ids.has(id))).toEqual(['c', 'd', 'e']);
	});
});
