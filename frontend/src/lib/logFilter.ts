import type { LogBucket, LogLine, LogsAnswer } from './apiTypes';
import { formatLocale, formatNumber, formatTime } from './format';
import { LOGS_HREF } from './navItems';

export type LogRange = '15m' | '1h' | '24h' | '7d' | 'custom';

export type LogLevel = '' | 'Information' | 'Warning' | 'Error';

export interface LogFilterState {
	range: LogRange;
	from: string;
	to: string;
	service: string[];
	excludeService: string[];
	level: LogLevel;
	text: string;
	correlationId: string;
}

export const REFRESH_MS = 10_000;
export const LOG_TEXT_MAX = 200;
export const LOG_CORRELATION_MAX = 128;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

export const RANGES: { id: LogRange; label: string; ms: number }[] = [
	{ id: '15m', label: '15 m', ms: 15 * MINUTE_MS },
	{ id: '1h', label: '1 h', ms: HOUR_MS },
	{ id: '24h', label: '24 h', ms: 24 * HOUR_MS },
	{ id: '7d', label: '7 d', ms: 7 * 24 * HOUR_MS },
	{ id: 'custom', label: 'Custom', ms: 0 }
];

export const LOG_LEVELS: { value: LogLevel; label: string }[] = [
	{ value: '', label: 'All' },
	{ value: 'Information', label: 'Information' },
	{ value: 'Warning', label: 'Warning' },
	{ value: 'Error', label: 'Error' }
];

export const NO_LOG_FILTER: LogFilterState = { range: '1h', from: '', to: '', service: [], excludeService: [], level: '', text: '', correlationId: '' };

function isoOf(local: string): string {
	const at = new Date(local);
	return Number.isNaN(at.getTime()) ? '' : at.toISOString();
}

function setIf(params: URLSearchParams, name: string, value: string): void {
	if (value) params.set(name, value);
}

export function toParams(filter: LogFilterState, now: number): URLSearchParams {
	const params = new URLSearchParams();
	if (filter.range === 'custom') {
		setIf(params, 'from', isoOf(filter.from));
		setIf(params, 'to', isoOf(filter.to));
	} else {
		const span = RANGES.find((r) => r.id === filter.range)?.ms ?? HOUR_MS;
		params.set('from', new Date(now - span).toISOString());
	}
	setIf(params, 'service', filter.service.join(','));
	setIf(params, 'excludeService', filter.excludeService.join(','));
	setIf(params, 'level', filter.level);
	setIf(params, 'text', filter.text.trim());
	setIf(params, 'correlationId', filter.correlationId.trim());
	return params;
}

export function logsPath(filter: LogFilterState, now: number, after: string | null = null): string {
	const params = toParams(filter, now);
	if (after) params.set('after', after);
	const search = params.toString();
	return search ? `${LOGS_HREF}?${search}` : LOGS_HREF;
}

export function onlyService(filter: LogFilterState, name: string): LogFilterState {
	return {
		...filter,
		service: filter.service.includes(name) ? filter.service.filter((s) => s !== name) : [...filter.service, name],
		excludeService: filter.excludeService.filter((s) => s !== name)
	};
}

export function leaveOutService(filter: LogFilterState, name: string): LogFilterState {
	return {
		...filter,
		service: filter.service.filter((s) => s !== name),
		excludeService: filter.excludeService.includes(name) ? filter.excludeService.filter((s) => s !== name) : [...filter.excludeService, name]
	};
}

export function dropService(filter: LogFilterState, name: string): LogFilterState {
	return { ...filter, service: filter.service.filter((s) => s !== name), excludeService: filter.excludeService.filter((s) => s !== name) };
}

export function serviceChips(filter: LogFilterState): { name: string; out: boolean }[] {
	return [...filter.service.map((name) => ({ name, out: false })), ...filter.excludeService.map((name) => ({ name, out: true }))];
}

export function errorShare(lines: number, errors: number): number {
	return lines > 0 ? errors / lines : 0;
}

export function errorShareLabel(lines: number, errors: number): string {
	const share = errorShare(lines, errors);
	if (errors === 0) return '0%';
	if (share < 0.001) return '<0.1%';
	return `${(share * 100).toFixed(share < 0.1 ? 1 : 0)}%`;
}

export function errorArc(lines: number, errors: number, circumference: number): number {
	return errors > 0 ? Math.max(errorShare(lines, errors) * circumference, 2) : 0;
}

export interface LogTable {
	lines: LogLine[];
	after: string | null;
	readFurther: boolean;
	open: string | null;
}

export const EMPTY_TABLE: LogTable = { lines: [], after: null, readFurther: false, open: null };

export function tableHeld(table: LogTable): boolean {
	return table.readFurther || table.open !== null;
}

export function withRead(table: LogTable, answer: Pick<LogsAnswer, 'lines' | 'after'>): LogTable {
	return tableHeld(table) ? table : { ...table, lines: answer.lines, after: answer.after };
}

export function readingFurther(table: LogTable): LogTable {
	return { ...table, readFurther: true };
}

export function withOlder(table: LogTable, answer: Pick<LogsAnswer, 'lines' | 'after'>): LogTable {
	return { ...table, lines: [...table.lines, ...answer.lines], after: answer.after, readFurther: true };
}

export function toggledLine(table: LogTable, id: string): LogTable {
	return { ...table, open: table.open === id ? null : id };
}

export function released(table: LogTable): LogTable {
	return { ...table, readFurther: false, open: null };
}

export function lineKey(line: LogLine, index: number): string {
	return `${line.at}|${line.service}|${line.message.length}|${index}`;
}

export function lineTime(at: string, locale = formatLocale()): string {
	return new Intl.DateTimeFormat(locale, { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(at));
}

export function bucketLabel(at: string, bucket: string, locale = formatLocale()): string {
	return bucket === '1m' ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(at)) : formatTime(at, locale);
}

function counted(count: number, one: string, locale: string): string {
	return `${formatNumber(count, 0, locale)} ${one}${count === 1 ? '' : 's'}`;
}

export function bucketTip(point: LogBucket, bucket: string, locale = formatLocale()): string {
	return `${bucketLabel(point.at, bucket, locale)}: ${counted(point.lines, 'line', locale)}, ${counted(point.errors, 'error', locale)}`;
}

export function bucketAt(x: number, width: number, count: number): number | null {
	if (count === 0 || width <= 0 || x < 0 || x >= width) return null;
	return Math.min(count - 1, Math.floor((x / width) * count));
}
