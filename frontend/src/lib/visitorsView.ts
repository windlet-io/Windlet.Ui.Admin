import type { SiteDay } from './apiTypes';

export const WINDOWS = [7, 30, 90] as const;
export type VisitorWindow = (typeof WINDOWS)[number];
export const DEFAULT_WINDOW: VisitorWindow = 30;

export const CONSENT_NOTE = 'Only visitors who accepted cookies on windlet.io are counted; pages are named by their route, never an account, node or order.';

export function windowOf(raw: string | null | undefined): VisitorWindow {
	const days = Number(raw);
	return WINDOWS.find((w) => w === days) ?? DEFAULT_WINDOW;
}

export function visitorsPath(days: VisitorWindow): string {
	return days === DEFAULT_WINDOW ? '/visitors' : `/visitors?days=${days}`;
}

function isoDay(ms: number): string {
	return new Date(ms).toISOString().slice(0, 10);
}

export function filledDays(daily: SiteDay[], days: number, todayMs: number): SiteDay[] {
	const counted = new Map(daily.map((d) => [d.date, d.users]));
	const today = Date.UTC(new Date(todayMs).getUTCFullYear(), new Date(todayMs).getUTCMonth(), new Date(todayMs).getUTCDate());
	const latest = daily.reduce((at, d) => Math.max(at, Date.parse(`${d.date}T00:00:00Z`) || 0), 0);
	const end = Math.max(today, latest);
	const out: SiteDay[] = [];
	for (let back = days - 1; back >= 0; back--) {
		const date = isoDay(end - back * 86_400_000);
		out.push({ date, users: counted.get(date) ?? 0 });
	}
	return out;
}

export interface Bar {
	x: number;
	width: number;
	height: number;
	day: SiteDay;
}

export function bars(days: SiteDay[], width: number, height: number): Bar[] {
	if (days.length === 0) return [];
	const top = Math.max(1, ...days.map((d) => d.users));
	const slot = width / days.length;
	const gap = Math.min(2, slot * 0.2);
	return days.map((day, i) => ({ x: i * slot + gap / 2, width: slot - gap, height: (day.users / top) * height, day }));
}

export function share(value: number, top: number): number {
	return top > 0 ? Math.round((value / top) * 100) : 0;
}
