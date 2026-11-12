import type { SiteAnalytics, SiteAnalyticsAnswer, SiteCountry, SiteDay, SiteSource } from './apiTypes';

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

export function filledDays(daily: SiteDay[], from: string, to: string): SiteDay[] {
	const counted = new Map(daily.map((d) => [d.date, d.users]));
	const first = Date.parse(`${from}T00:00:00Z`);
	const last = Date.parse(`${to}T00:00:00Z`);
	if (!Number.isFinite(first) || !Number.isFinite(last) || last < first || last - first >= Math.max(...WINDOWS) * 86_400_000) return [];
	const out: SiteDay[] = [];
	for (let at = first; at <= last; at += 86_400_000) {
		const date = isoDay(at);
		out.push({ date, users: counted.get(date) ?? 0 });
	}
	return out;
}

export function reportFor(answer: SiteAnalyticsAnswer | null, days: VisitorWindow): SiteAnalytics | null {
	return answer?.configured && answer.days === days ? answer : null;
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

export function nowFrom(countries: SiteCountry[]): string {
	const named = countries.filter((c) => c.users > 0).map((c) => c.country);
	return named.length === 0 ? 'in the last 30 minutes' : `in the last 30 minutes, from ${named.join(', ')}`;
}

export function categoryName(category: string): string {
	return category ? `${category.charAt(0).toUpperCase()}${category.slice(1)}` : 'Unknown';
}

export function sourceName(source: SiteSource): string {
	const site = source.source.trim();
	return site && !site.startsWith('(') ? `${source.channel} · ${site}` : source.channel;
}
