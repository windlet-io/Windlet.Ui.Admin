import type { LogBucket, LogCount, LogLine, LogSummary } from './apiTypes';
import { RANGES, type LogFilterState, type LogTable } from './logFilter';

export const PLATFORM_LOGS_TYPE = 'PlatformLogs';

export const SETTLE_MS = 7_000;
export const RECENT_MS = 60_000;
export const RECENT_MAX = 500;
export const LIVE_TABLE_MAX = 1_000;

const ERROR_LEVELS = ['Error', 'Critical'];
const BUCKET_MS: Record<string, number> = { '1m': 60_000, '30m': 30 * 60_000 };

export interface PlatformLogs {
	lines: LogLine[];
	missed: boolean;
}

function text(value: unknown): string | null {
	return typeof value === 'string' && value !== '' ? value : null;
}

function lineOf(value: unknown): LogLine | null {
	if (typeof value !== 'object' || value === null) return null;
	const v = value as Record<string, unknown>;
	const at = text(v.at);
	const service = text(v.service);
	const level = text(v.level);
	if (!at || Number.isNaN(Date.parse(at)) || !service || !level || typeof v.message !== 'string') return null;
	return {
		at,
		service,
		level,
		correlationId: text(v.correlationId),
		commandType: text(v.commandType),
		message: v.message,
		errorType: text(v.errorType),
		errorMessage: text(v.errorMessage),
		stackTrace: text(v.stackTrace),
		logger: text(v.logger),
		pod: text(v.pod),
		node: text(v.node),
		image: text(v.image)
	};
}

export function platformLogsOf(data: Record<string, unknown>): PlatformLogs | null {
	if (!Array.isArray(data.lines)) return null;
	const lines = data.lines.map(lineOf).filter((l): l is LogLine => l !== null);
	return { lines, missed: data.missed === true };
}

export function sameLine(line: LogLine): string {
	return `${Date.parse(line.at)}|${line.service}|${line.level}|${line.message}`;
}

export function unseen(lines: LogLine[], seen: LogLine[]): LogLine[] {
	const copies = new Map<string, number>();
	for (const line of seen) copies.set(sameLine(line), (copies.get(sameLine(line)) ?? 0) + 1);
	return lines.filter((line) => {
		const key = sameLine(line);
		const left = copies.get(key) ?? 0;
		if (left === 0) return true;
		copies.set(key, left - 1);
		return false;
	});
}

export function folds(filter: LogFilterState): boolean {
	return filter.text.trim() === '' && filter.sort === 'at' && filter.order === 'desc';
}

function inWindow(filter: LogFilterState, at: number): boolean {
	if (filter.range !== 'custom') return true;
	const from = filter.from ? Date.parse(filter.from) : NaN;
	const to = filter.to ? Date.parse(filter.to) : NaN;
	return !(at < from) && !(at > to);
}

export function sharedMatch(filter: LogFilterState, line: LogLine): boolean {
	if (!inWindow(filter, Date.parse(line.at))) return false;
	if (filter.level === 'Error' ? !ERROR_LEVELS.includes(line.level) : filter.level !== '' && line.level !== filter.level) return false;
	const correlationId = filter.correlationId.trim();
	return correlationId === '' || line.correlationId === correlationId;
}

export function narrowedMatch(filter: LogFilterState, line: LogLine): boolean {
	if (filter.service.length > 0 && !filter.service.includes(line.service)) return false;
	return !filter.excludeService.includes(line.service) && sharedMatch(filter, line);
}

function counted(counts: LogCount[], name: string): LogCount[] {
	return counts.some((c) => c.name === name) ? counts.map((c) => (c.name === name ? { name, count: c.count + 1 } : c)) : [...counts, { name, count: 1 }];
}

function onTimeline(timeline: LogBucket[], bucket: string, at: number, error: boolean): LogBucket[] {
	const step = BUCKET_MS[bucket];
	if (!step) return timeline;
	const start = Math.floor(at / step) * step;
	const index = timeline.findIndex((p) => Date.parse(p.at) === start);
	if (index >= 0) return timeline.map((p, i) => (i === index ? { ...p, lines: p.lines + 1, errors: p.errors + (error ? 1 : 0) } : p));
	const last = timeline.length > 0 ? Date.parse(timeline[timeline.length - 1].at) : null;
	if (last !== null && start < last) return timeline;
	const next = [...timeline];
	if (last !== null) for (let gap = last + step; gap < start; gap += step) next.push({ at: new Date(gap).toISOString(), lines: 0, errors: 0 });
	next.push({ at: new Date(start).toISOString(), lines: 1, errors: error ? 1 : 0 });
	return next;
}

export function summaryWith(summary: LogSummary, filter: LogFilterState, lines: LogLine[]): LogSummary {
	let next = summary;
	for (const line of lines) {
		if (!sharedMatch(filter, line)) continue;
		next = { ...next, services: counted(next.services, line.service) };
		if (!narrowedMatch(filter, line)) continue;
		const error = ERROR_LEVELS.includes(line.level);
		const at = Date.parse(line.at);
		next = {
			...next,
			to: at > Date.parse(next.to) ? line.at : next.to,
			lines: next.lines + 1,
			errors: next.errors + (error ? 1 : 0),
			levels: counted(next.levels, line.level),
			timeline: onTimeline(next.timeline, next.bucket, at, error)
		};
	}
	return next;
}

export function tableWith(table: LogTable, filter: LogFilterState, lines: LogLine[]): LogTable {
	const fresh = unseen(lines, table.lines).filter((l) => narrowedMatch(filter, l));
	if (fresh.length === 0) return table;
	return { ...table, lines: [...fresh, ...table.lines].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) };
}

export function notYetStored(told: LogLine[], answered: LogLine[], after: string | null, filter: LogFilterState): LogLine[] {
	if (!folds(filter)) return [];
	const oldest = answered.length > 0 ? Date.parse(answered[answered.length - 1].at) : null;
	return unseen(told, answered).filter((l) => narrowedMatch(filter, l) && (after === null || oldest === null || Date.parse(l.at) >= oldest));
}

export function slid(filter: LogFilterState, summary: LogSummary, now: number): boolean {
	const span = RANGES.find((r) => r.id === filter.range)?.ms ?? 0;
	if (filter.range === 'custom' || span === 0) return false;
	return now - span - Date.parse(summary.from) > span / 10;
}

export interface Told {
	at: number;
	lines: LogLine[];
}

export function keptRecent(recent: Told[], heard: Told): Told[] {
	const kept = [...recent.filter((t) => heard.at - t.at <= RECENT_MS), heard];
	let lines = 0;
	for (let i = kept.length - 1; i >= 0; i--) {
		lines += kept[i].lines.length;
		if (lines > RECENT_MAX) return kept.slice(Math.min(i + 1, kept.length - 1));
	}
	return kept;
}

export function recentLines(recent: Told[], now: number): LogLine[] {
	return recent.filter((t) => now - t.at <= RECENT_MS).flatMap((t) => t.lines);
}
