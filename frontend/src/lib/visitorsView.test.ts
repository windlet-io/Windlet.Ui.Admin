import { describe, expect, it } from 'vitest';
import { bars, categoryName, filledDays, nowFrom, reportFor, share, sourceName, visitorsPath, windowOf } from './visitorsView';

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

	it('shows every day of the window the API names, a day nobody came as zero', () => {
		const days = filledDays([{ date: '2026-11-12', users: 4 }, { date: '2026-11-10', users: 2 }], '2026-11-10', '2026-11-12');
		expect(days).toEqual([
			{ date: '2026-11-10', users: 2 },
			{ date: '2026-11-11', users: 0 },
			{ date: '2026-11-12', users: 4 }
		]);
		expect(filledDays([], '2026-11-06', '2026-11-12')).toHaveLength(7);
		expect(filledDays([], '', '')).toEqual([]);
		expect(filledDays([], '0001-01-01', '2026-11-12')).toEqual([]);
		expect(filledDays([], '2026-11-12', '2026-11-06')).toEqual([]);
		expect(filledDays([], '2026-08-15', '2026-11-12')).toHaveLength(90);
	});

	it('names the countries visitors are in now, and none when nobody is', () => {
		expect(nowFrom([])).toBe('in the last 30 minutes');
		expect(nowFrom([{ country: 'Italy', users: 2 }, { country: 'Germany', users: 1 }])).toBe('in the last 30 minutes, from Italy, Germany');
		expect(nowFrom([{ country: 'Italy', users: 0 }])).toBe('in the last 30 minutes');
	});

	it('names a device category and a source plainly', () => {
		expect(categoryName('desktop')).toBe('Desktop');
		expect(categoryName('')).toBe('Unknown');
		expect(sourceName({ channel: 'Organic Search', source: 'google', users: 3 })).toBe('Organic Search · google');
		expect(sourceName({ channel: 'Direct', source: '(direct)', users: 3 })).toBe('Direct');
		expect(sourceName({ channel: 'Unassigned', source: '(not set)', users: 1 })).toBe('Unassigned');
		expect(sourceName({ channel: 'Referral', source: ' ', users: 1 })).toBe('Referral');
	});

	it('shows figures only for the window chosen, and none when not set up', () => {
		const week = { configured: true as const, days: 7, from: '2026-11-06', to: '2026-11-12', realtime_users: 0, active_users: 0, daily: [], top_pages: [], top_events: [], realtime_countries: [], countries: [], device_categories: [], sources: [] };
		expect(reportFor(week, 7)).toBe(week);
		expect(reportFor(week, 90)).toBeNull();
		expect(reportFor({ configured: false }, 7)).toBeNull();
		expect(reportFor(null, 7)).toBeNull();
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
