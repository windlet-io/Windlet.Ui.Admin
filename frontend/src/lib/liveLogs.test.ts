import { describe, expect, it } from 'vitest';
import type { LogLine, LogSummary } from './apiTypes';
import { folds, keptRecent, narrowedMatch, notYetStored, platformLogsOf, RECENT_MAX, RECENT_MS, recentLines, sharedMatch, slid, summaryWith, tableWith, unseen } from './liveLogs';
import { EMPTY_TABLE, NO_LOG_FILTER, type LogFilterState } from './logFilter';

function line(at: string, service = 'windlet-market', level = 'Information', message = `at ${at}`, correlationId: string | null = null): LogLine {
	return { at, service, level, correlationId, commandType: null, message, errorType: null, errorMessage: null, stackTrace: null, logger: null, pod: null, node: null, image: null };
}

const summary = (over: Partial<LogSummary> = {}): LogSummary => ({
	from: '2026-11-07T17:00:00Z',
	to: '2026-11-07T18:00:00Z',
	lines: 3,
	errors: 1,
	services: [
		{ name: 'windlet-market', count: 2 },
		{ name: 'windlet-api', count: 1 }
	],
	levels: [
		{ name: 'Information', count: 2 },
		{ name: 'Error', count: 1 }
	],
	bucket: '1m',
	timeline: [{ at: '2026-11-07T17:59:00.000Z', lines: 3, errors: 1 }],
	...over
});

const filter = (over: Partial<LogFilterState> = {}): LogFilterState => ({ ...NO_LOG_FILTER, ...over });

describe('platformLogsOf', () => {
	it('reads the lines as list-log-lines answers them, leaves out what is not a line, and knows a missed marker', () => {
		const told = platformLogsOf({
			lines: [{ ...line('2026-11-07T18:00:00Z'), errorType: '' }, { at: 'no', service: 's', level: 'l', message: 'm' }, { at: '2026-11-07T18:00:00Z', level: 'l', message: 'm' }, 7]
		});
		expect(told?.lines).toEqual([line('2026-11-07T18:00:00Z')]);
		expect(told?.missed).toBe(false);
		expect(platformLogsOf({ lines: [], missed: true })).toEqual({ lines: [], missed: true });
		expect(platformLogsOf({ lines: 'no' })).toBeNull();
	});
});

describe('what a new line matches', () => {
	it('folds only where the store would answer the same: no text, the newest first', () => {
		expect(folds(NO_LOG_FILTER)).toBe(true);
		expect(folds(filter({ text: 'boom' }))).toBe(false);
		expect(folds(filter({ text: '  ' }))).toBe(true);
		expect(folds(filter({ sort: 'service', order: 'asc' }))).toBe(false);
		expect(folds(filter({ order: 'asc' }))).toBe(false);
	});

	it('takes Critical as an error, the correlation id exactly, and a custom window by its ends', () => {
		const critical = line('2026-11-07T18:00:00Z', 'windlet-api', 'Critical', 'down', 'job-1');
		expect(sharedMatch(filter({ level: 'Error' }), critical)).toBe(true);
		expect(sharedMatch(filter({ level: 'Warning' }), critical)).toBe(false);
		expect(sharedMatch(filter({ correlationId: ' job-1 ' }), critical)).toBe(true);
		expect(sharedMatch(filter({ correlationId: 'job-2' }), critical)).toBe(false);
		expect(sharedMatch(filter({ range: 'custom', from: '2026-11-07T17:00:00Z', to: '' }), critical)).toBe(true);
		expect(sharedMatch(filter({ range: 'custom', from: '', to: '2026-11-07T17:00:00Z' }), critical)).toBe(false);
	});

	it('narrows by the services chosen and left out', () => {
		const api = line('2026-11-07T18:00:00Z', 'windlet-api');
		expect(narrowedMatch(filter({ service: ['windlet-market'] }), api)).toBe(false);
		expect(narrowedMatch(filter({ service: ['windlet-api'] }), api)).toBe(true);
		expect(narrowedMatch(filter({ excludeService: ['windlet-api'] }), api)).toBe(false);
	});
});

describe('summaryWith', () => {
	it('counts a new line in every panel and on the timeline, a new bucket after the gap it left', () => {
		const next = summaryWith(summary(), NO_LOG_FILTER, [line('2026-11-07T18:01:30Z', 'windlet-node', 'Critical'), line('2026-11-07T17:59:10Z')]);
		expect(next.lines).toBe(5);
		expect(next.errors).toBe(2);
		expect(next.services).toEqual([
			{ name: 'windlet-market', count: 3 },
			{ name: 'windlet-api', count: 1 },
			{ name: 'windlet-node', count: 1 }
		]);
		expect(next.levels).toEqual([
			{ name: 'Information', count: 3 },
			{ name: 'Error', count: 1 },
			{ name: 'Critical', count: 1 }
		]);
		expect(next.timeline).toEqual([
			{ at: '2026-11-07T17:59:00.000Z', lines: 4, errors: 1 },
			{ at: '2026-11-07T18:00:00.000Z', lines: 0, errors: 0 },
			{ at: '2026-11-07T18:01:00.000Z', lines: 1, errors: 1 }
		]);
		expect(next.to).toBe('2026-11-07T18:01:30Z');
	});

	it('counts a line the services leave out in the services panel alone, and a line the level leaves out nowhere', () => {
		const next = summaryWith(summary(), filter({ excludeService: ['windlet-api'], level: 'Information' }), [line('2026-11-07T18:00:10Z', 'windlet-api'), line('2026-11-07T18:00:20Z', 'windlet-market', 'Warning')]);
		expect(next.services).toEqual([
			{ name: 'windlet-market', count: 2 },
			{ name: 'windlet-api', count: 2 }
		]);
		expect(next.lines).toBe(3);
		expect(next.timeline).toHaveLength(1);
	});

	it('adds to the half-hour bucket a line falls in, and leaves the timeline be for a line older than it', () => {
		const half = summary({ bucket: '30m', timeline: [{ at: '2026-11-07T17:30:00.000Z', lines: 1, errors: 0 }] });
		expect(summaryWith(half, NO_LOG_FILTER, [line('2026-11-07T17:59:59Z')]).timeline).toEqual([{ at: '2026-11-07T17:30:00.000Z', lines: 2, errors: 0 }]);
		expect(summaryWith(half, NO_LOG_FILTER, [line('2026-11-07T17:00:00Z')]).timeline).toEqual(half.timeline);
	});
});

describe('tableWith', () => {
	it('puts new lines the filter keeps first, the newest first, never one it shows already', () => {
		const shown = { ...EMPTY_TABLE, lines: [line('2026-11-07T18:00:00Z')], after: 'cursor' };
		const next = tableWith(shown, filter({ excludeService: ['windlet-api'] }), [
			line('2026-11-07T18:00:01Z'),
			line('2026-11-07T18:00:02Z'),
			line('2026-11-07T18:00:00.000Z', 'windlet-market', 'Information', 'at 2026-11-07T18:00:00Z'),
			line('2026-11-07T18:00:03Z', 'windlet-api')
		]);
		expect(next.lines.map((l) => l.at)).toEqual(['2026-11-07T18:00:02Z', '2026-11-07T18:00:01Z', '2026-11-07T18:00:00Z']);
		expect(next.after).toBe('cursor');
		expect(tableWith(shown, NO_LOG_FILTER, [line('2026-11-07T18:00:00Z')])).toBe(shown);
	});
});

describe('unseen', () => {
	it('matches the same line by count, so a line logged twice in one millisecond is two lines', () => {
		const ok = line('2026-11-07T18:00:00Z', 'windlet-api', 'Information', 'ok');
		expect(unseen([ok, ok, ok], [ok])).toEqual([ok, ok]);
		expect(unseen([ok], [ok, ok])).toEqual([]);
		expect(notYetStored([ok, ok], [ok], null, NO_LOG_FILTER)).toEqual([ok]);
	});
});

describe('notYetStored', () => {
	const told = [line('2026-11-07T18:00:05Z'), line('2026-11-07T18:00:01Z'), line('2026-11-07T17:59:00Z'), line('2026-11-07T18:00:06Z', 'windlet-api')];
	const answered = [line('2026-11-07T18:00:01Z'), line('2026-11-07T18:00:00Z')];

	it('gives the told lines a full page did not answer and newer than its oldest, under the filter', () => {
		expect(notYetStored(told, answered, 'cursor', filter({ excludeService: ['windlet-api'] })).map((l) => l.at)).toEqual(['2026-11-07T18:00:05Z']);
	});

	it('gives any told line a read with nothing further did not answer, and none for a filter the store alone answers', () => {
		expect(notYetStored(told, answered, null, NO_LOG_FILTER).map((l) => l.at)).toEqual(['2026-11-07T18:00:05Z', '2026-11-07T17:59:00Z', '2026-11-07T18:00:06Z']);
		expect(notYetStored(told, [], 'cursor', NO_LOG_FILTER)).toHaveLength(4);
		expect(notYetStored(told, answered, null, filter({ text: 'boom' }))).toEqual([]);
	});
});

describe('slid', () => {
	it('says a relative window moved a tenth of its span past the summary, never a custom one', () => {
		const from = Date.parse('2026-11-07T17:00:00Z');
		const hour = 3_600_000;
		expect(slid(NO_LOG_FILTER, summary(), from + hour + hour / 10)).toBe(false);
		expect(slid(NO_LOG_FILTER, summary(), from + hour + hour / 10 + 1)).toBe(true);
		expect(slid(filter({ range: 'custom' }), summary(), from + 10 * hour)).toBe(false);
	});
});

describe('the lines told of late', () => {
	it('keeps a minute of them and at most RECENT_MAX lines, the newest', () => {
		const many = (n: number) => Array.from({ length: n }, (_, i) => line(new Date(Date.UTC(2026, 10, 7, 18, 0, 0, i)).toISOString()));
		let recent = keptRecent([], { at: 0, lines: many(2) });
		recent = keptRecent(recent, { at: RECENT_MS + 1, lines: many(3) });
		expect(recent.map((t) => t.lines.length)).toEqual([3]);
		recent = keptRecent(recent, { at: RECENT_MS + 2, lines: many(RECENT_MAX - 1) });
		expect(recent.map((t) => t.lines.length)).toEqual([RECENT_MAX - 1]);
		expect(keptRecent([], { at: 0, lines: many(RECENT_MAX + 1) })).toHaveLength(1);
		expect(recentLines(recent, RECENT_MS * 3)).toEqual([]);
		expect(recentLines(recent, RECENT_MS + 3)).toHaveLength(RECENT_MAX - 1);
	});
});
