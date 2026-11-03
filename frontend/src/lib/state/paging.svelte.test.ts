import { afterEach, describe, expect, it, vi } from 'vitest';
import { Paging } from './paging.svelte';
import { CHOICE_PREFIX } from './remembered';

function storage(items: Record<string, string> = {}): Storage {
	return {
		getItem: (k: string) => items[k] ?? null,
		setItem: (k: string, v: string) => void (items[k] = v),
		removeItem: (k: string) => void delete items[k],
		clear: () => undefined,
		key: () => null,
		length: 0
	};
}

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

afterEach(() => vi.unstubAllGlobals());

describe('a paged list', () => {
	it('shows 10 rows from the first page until the browser says otherwise', () => {
		vi.stubGlobal('localStorage', storage());
		const paging = new Paging('usage');
		paging.restore();
		expect(paging.of(numbers(23)).items).toEqual(numbers(10));
	});

	it('keeps the size chosen for this list alone, and goes back to the first page', () => {
		const items: Record<string, string> = {};
		vi.stubGlobal('localStorage', storage(items));
		const usage = new Paging('usage');
		usage.page = 3;
		usage.choose(25);
		expect(usage.page).toBe(1);
		expect(usage.of(numbers(60)).items).toEqual(numbers(25));
		expect(items[CHOICE_PREFIX + 'page-size:usage']).toBe('25');

		const again = new Paging('usage');
		again.restore();
		expect(again.size).toBe(25);
		const other = new Paging('workloads');
		other.restore();
		expect(other.size).toBe(10);
	});

	it('takes the default over a size it does not offer, and when the browser keeps nothing', () => {
		vi.stubGlobal('localStorage', storage({ [CHOICE_PREFIX + 'page-size:usage']: '1000' }));
		const paging = new Paging('usage');
		paging.restore();
		expect(paging.size).toBe(10);

		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		const blocked = new Paging('usage');
		blocked.restore();
		expect(blocked.size).toBe(10);
		expect(() => blocked.choose(50)).not.toThrow();
		expect(blocked.size).toBe(50);
	});

	it('refuses a size it does not offer', () => {
		vi.stubGlobal('localStorage', storage());
		const paging = new Paging('usage');
		paging.choose(7);
		expect(paging.size).toBe(10);
	});
});
