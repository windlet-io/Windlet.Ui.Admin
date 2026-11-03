import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_SIZE, PAGE_SIZES, paged, pagerShown, pageSizeOf, pageWords, rangeWords } from './paging.js';

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('paged', () => {
	it('shows the size asked for, from the start, with nothing before it', () => {
		const p = paged(numbers(23), 1, 10);
		expect(p.items).toEqual(numbers(10));
		expect(p).toMatchObject({ page: 1, pages: 3, previous: null, next: 2, first: 1, last: 10, total: 23 });
	});

	it('has a page either side in the middle', () => {
		expect(paged(numbers(23), 2, 10)).toMatchObject({ previous: 1, next: 3, first: 11, last: 20 });
	});

	it('shows what is left on the last page, with nothing after it', () => {
		const p = paged(numbers(23), 3, 10);
		expect(p.items).toEqual([21, 22, 23]);
		expect(p).toMatchObject({ page: 3, pages: 3, previous: 2, next: null, first: 21, last: 23 });
	});

	it('is one page when the list fits, exactly or under', () => {
		expect(paged(numbers(10), 1, 10).pages).toBe(1);
		expect(paged(numbers(3), 1, 10).pages).toBe(1);
		expect(paged(numbers(11), 1, 10).pages).toBe(2);
	});

	it('shows the last page there is when the list shrank under the one asked for', () => {
		const p = paged(numbers(12), 5, 10);
		expect(p.page).toBe(2);
		expect(p.items).toEqual([11, 12]);
	});

	it('holds nothing for an empty list', () => {
		expect(paged([], 1, 10)).toEqual({ items: [], page: 1, pages: 1, previous: null, next: null, first: 0, last: 0, total: 0 });
	});
});

describe('the page size', () => {
	it('is 10 by default, from a choice of 10, 25, 50 and 100', () => {
		expect(DEFAULT_PAGE_SIZE).toBe(10);
		expect([...PAGE_SIZES]).toEqual([10, 25, 50, 100]);
	});

	it('takes a size it offers, and the default for anything else', () => {
		expect(pageSizeOf('25')).toBe(25);
		expect(pageSizeOf('100')).toBe(100);
		expect(pageSizeOf('7')).toBe(10);
		expect(pageSizeOf('25.0')).toBe(10);
		expect(pageSizeOf(null)).toBe(10);
	});

	it('shows the pager once a list holds more than the smallest size, so a larger size chosen can be set back', () => {
		expect(pagerShown(10)).toBe(false);
		expect(pagerShown(11)).toBe(true);
		expect(pagerShown(0)).toBe(false);
	});
});

describe('the words under a list', () => {
	it('says the range and the page, with a plus when more can be read than is held', () => {
		const shown = paged(numbers(50), 5, 10);
		expect(rangeWords(shown, false)).toBe('41–50 of 50');
		expect(pageWords(shown, false)).toBe('Page 5 of 5');
		expect(rangeWords(shown, true)).toBe('41–50 of 50+');
		expect(pageWords(shown, true)).toBe('Page 5 of 5+');
	});
});
