import { describe, expect, it } from 'vitest';
import { bars, filledDays, share, visitorsPath, windowOf } from './visitorsView';

describe('the visitors page', () => {
	it('reads 7, 30 or 90 days, and 30 for anything else', () => {
		expect(windowOf('7')).toBe(7);
		expect(windowOf('90')).toBe(90);
		expect(windowOf('14')).toBe(30);
		expect(windowOf('week')).toBe(30);
		expect(windowOf(null)).toBe(30);
		expect(visitorsPath(30)).toBe('/visitors');
		expect(visitorsPath(7)).toBe('/visitors?days=7');
	});

	it('shows every day of the window, a day nobody came as zero', () => {
		const today = Date.UTC(2026, 10, 12, 15, 30);
		const days = filledDays([{ date: '2026-11-12', users: 4 }, { date: '2026-11-10', users: 2 }], 3, today);
		expect(days).toEqual([
			{ date: '2026-11-10', users: 2 },
			{ date: '2026-11-11', users: 0 },
			{ date: '2026-11-12', users: 4 }
		]);
	});

	it("ends on the property's today when it is ahead of the browser's", () => {
		const justAfterMidnightInRome = Date.UTC(2026, 10, 12, 23, 30);
		const days = filledDays([{ date: '2026-11-13', users: 5 }], 2, justAfterMidnightInRome);
		expect(days).toEqual([
			{ date: '2026-11-12', users: 0 },
			{ date: '2026-11-13', users: 5 }
		]);
	});

	it('draws the busiest day full height and an empty window flat', () => {
		const drawn = bars([{ date: 'a', users: 1 }, { date: 'b', users: 4 }], 100, 50);
		expect(drawn.map((b) => b.height)).toEqual([12.5, 50]);
		expect(drawn[1]?.x).toBeGreaterThan(drawn[0]?.x ?? 0);
		expect(bars([{ date: 'a', users: 0 }], 100, 50)[0]?.height).toBe(0);
		expect(bars([], 100, 50)).toEqual([]);
	});

	it('measures a row against the top one', () => {
		expect(share(5, 20)).toBe(25);
		expect(share(0, 0)).toBe(0);
	});
});
