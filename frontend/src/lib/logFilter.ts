import type { LogBucket, LogCount, LogLine, LogsAnswer } from './apiTypes';
import { formatLocale, formatNumber, formatTime } from './format';
import { LOGS_HREF } from './navItems';

export type LogRange = '15m' | '1h' | '24h' | '7d' | 'custom';

export type LogLevel = '' | 'Information' | 'Warning' | 'Error';

export type LogColumn = 'at' | 'service' | 'level' | 'correlationId' | 'errorType' | 'logger';

export type LogOrder = 'asc' | 'desc';

export interface LogFilterState {
	range: LogRange;
	from: string;
	to: string;
	service: string[];
	excludeService: string[];
	level: LogLevel;
	text: string;
	correlationId: string;
	sort: LogColumn;
	order: LogOrder;
}

export const REFRESH_MS = 10_000;
export const LOG_TEXT_MAX = 200;
export const LOG_CORRELATION_MAX = 128;

const WORD_SMALLEST_REM = 0.8;
const WORD_LARGEST_REM = 1.7;
const FILTERABLE_LEVELS: LogLevel[] = ['Information', 'Warning', 'Error'];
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

export const NO_LOG_FILTER: LogFilterState = { range: '1h', from: '', to: '', service: [], excludeService: [], level: '', text: '', correlationId: '', sort: 'at', order: 'desc' };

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
	if (filter.sort !== 'at' || filter.order !== 'desc') {
		params.set('sort', filter.sort);
		params.set('order', filter.order);
	}
	return params;
}

export const LOG_READ_SIZE = 50;

export function logReadSize(pageSize: number): number {
	return Math.max(LOG_READ_SIZE, pageSize);
}

export function logsPath(filter: LogFilterState, now: number, after: string | null = null, pageSize: number = LOG_READ_SIZE): string {
	const params = toParams(filter, now);
	if (after) params.set('after', after);
	if (logReadSize(pageSize) > LOG_READ_SIZE) params.set('limit', String(logReadSize(pageSize)));
	const search = params.toString();
	return search ? `${LOGS_HREF}?${search}` : LOGS_HREF;
}

export function orderBy(filter: LogFilterState, column: LogColumn): LogFilterState {
	if (filter.sort === column) return { ...filter, order: filter.order === 'asc' ? 'desc' : 'asc' };
	return { ...filter, sort: column, order: column === 'at' ? 'desc' : 'asc' };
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

export function serviceCloud(services: LogCount[]): LogCount[] {
	return [...services].sort((a, b) => a.name.localeCompare(b.name));
}

export function wordRem(count: number, largest: number): number {
	return WORD_SMALLEST_REM + (WORD_LARGEST_REM - WORD_SMALLEST_REM) * (Math.log1p(count) / Math.log1p(Math.max(1, largest)));
}

export function compactCount(count: number, locale = formatLocale()): string {
	return new Intl.NumberFormat(locale, { notation: 'compact' }).format(count);
}

export interface LevelRow {
	name: string;
	count: number | null;
	target: LogLevel;
	chosen: boolean;
}

export function levelFilterOf(name: string): LogLevel {
	if (name === 'Critical') return 'Error';
	return (FILTERABLE_LEVELS as string[]).includes(name) ? (name as LogLevel) : '';
}

export function levelRows(levels: LogCount[], selected: LogLevel): LevelRow[] {
	const names = [...FILTERABLE_LEVELS, ...levels.map((l) => l.name).filter((name) => !(FILTERABLE_LEVELS as string[]).includes(name))];
	return names.map((name) => {
		const target = levelFilterOf(name);
		const chosen = target !== '' && target === selected;
		const answered = levels.find((l) => l.name === name)?.count;
		return { name, target, chosen, count: answered ?? (selected && !chosen ? null : 0) };
	});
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

export function withFirstRead(table: LogTable, answer: Pick<LogsAnswer, 'lines' | 'after'>): LogTable {
	return withRead(released(table), answer);
}

export function readingFurther(table: LogTable): LogTable {
	return { ...table, readFurther: true };
}

export function heldPast(table: LogTable, page: number): LogTable {
	return page > 1 && !table.readFurther ? readingFurther(table) : table;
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
	if (count === 0 || width <= 0 || x < 0 || x > width) return null;
	return Math.round((x / width) * (count - 1));
}

function roundStep(rough: number): number {
	const power = 10 ** Math.floor(Math.log10(rough));
	const leading = rough / power;
	return Math.max(1, (leading <= 1 ? 1 : leading <= 2 ? 2 : leading <= 5 ? 5 : 10) * power);
}

export function timelineScale(values: number[]): { ceiling: number; ticks: number[] } {
	const busiest = Math.max(1, ...values);
	const step = roundStep(busiest / 4);
	const ceiling = Math.ceil(busiest / step) * step;
	return { ceiling, ticks: Array.from({ length: Math.round(ceiling / step) + 1 }, (_, i) => i * step) };
}

export function timelineX(index: number, count: number, width: number): number {
	return count < 2 ? width / 2 : (index / (count - 1)) * width;
}

export function timelineY(value: number, ceiling: number, height: number): number {
	return height - (value / ceiling) * height;
}

export function timelinePath(values: number[], ceiling: number, width: number, height: number): string {
	const path = values.map((value, i) => `${i ? 'L' : 'M'}${timelineX(i, values.length, width)},${timelineY(value, ceiling, height)}`).join(' ');
	return values.length === 1 ? `${path} ${path.replace('M', 'L')}` : path;
}

export function tickIndexes(count: number, wanted: number): number[] {
	if (count <= wanted) return Array.from({ length: count }, (_, i) => i);
	return Array.from({ length: wanted }, (_, i) => Math.round((i * (count - 1)) / (wanted - 1)));
}
