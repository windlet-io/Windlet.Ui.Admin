import { describe, expect, it } from 'vitest';
import type { LogLine } from './apiTypes';
import {
	bucketAt,
	bucketLabel,
	bucketTip,
	compactCount,
	dropService,
	EMPTY_TABLE,
	errorArc,
	errorShareLabel,
	leaveOutService,
	levelFilterOf,
	levelRows,
	lineKey,
	lineTime,
	heldPast,
	LOG_READ_SIZE,
	logsPath,
	NO_LOG_FILTER,
	onlyService,
	orderBy,
	readingFurther,
	released,
	serviceChips,
	serviceCloud,
	tableHeld,
	tickIndexes,
	timelinePath,
	timelineScale,
	toggledLine,
	toParams,
	wordRem,
	withOlder,
	withFirstRead,
	withRead,
	type LogFilterState
} from './logFilter';

const NOW = Date.parse('2026-11-01T12:00:00.000Z');

function line(message: string): LogLine {
	return {
		at: '2026-11-01T11:59:00Z',
		service: 'market',
		level: 'Information',
		correlationId: null,
		commandType: null,
		message,
		errorType: null,
		errorMessage: null,
		stackTrace: null,
		logger: null,
		pod: null,
		node: null,
		image: null
	};
}

describe('the parameters a filter makes', () => {
	it('reads a relative range against the moment of the read, so a refresh moves with the clock', () => {
		const first = toParams({ ...NO_LOG_FILTER, range: '15m' }, NOW);
		expect(first.get('from')).toBe('2026-11-01T11:45:00.000Z');
		expect(first.has('to')).toBe(false);
		const later = toParams({ ...NO_LOG_FILTER, range: '15m' }, NOW + 10_000);
		expect(later.get('from')).toBe('2026-11-01T11:45:10.000Z');
	});

	it.each([
		['1h', '2026-11-01T11:00:00.000Z'],
		['24h', '2026-10-31T12:00:00.000Z'],
		['7d', '2026-10-25T12:00:00.000Z']
	] as const)('spans %s back from now', (range, from) => {
		expect(toParams({ ...NO_LOG_FILTER, range }, NOW).get('from')).toBe(from);
	});

	it('sends a custom range as the instants its inputs hold, whatever the clock says', () => {
		const filter: LogFilterState = { ...NO_LOG_FILTER, range: 'custom', from: '2026-10-30T08:00', to: '2026-10-30T09:30' };
		const params = toParams(filter, NOW);
		expect(params.get('from')).toBe(new Date('2026-10-30T08:00').toISOString());
		expect(params.get('to')).toBe(new Date('2026-10-30T09:30').toISOString());
		expect(toParams(filter, NOW + 60_000).toString()).toBe(params.toString());
	});

	it('leaves out a custom bound that is empty or not a date, for the query to default', () => {
		expect(toParams({ ...NO_LOG_FILTER, range: 'custom' }, NOW).toString()).toBe('');
		expect(toParams({ ...NO_LOG_FILTER, range: 'custom', from: 'soon', to: '2026-10-30T09:30' }, NOW).has('from')).toBe(false);
	});

	it('names the services kept and the services left out, comma separated', () => {
		const params = toParams({ ...NO_LOG_FILTER, service: ['api', 'market'], excludeService: ['telemetry', 'synchroniser'] }, NOW);
		expect(params.get('service')).toBe('api,market');
		expect(params.get('excludeService')).toBe('telemetry,synchroniser');
	});

	it('drops every empty value, a text of spaces among them, and trims the rest', () => {
		const bare = toParams({ ...NO_LOG_FILTER, text: '   ', correlationId: ' ' }, NOW);
		expect([...bare.keys()]).toEqual(['from']);
		const full = toParams({ ...NO_LOG_FILTER, level: 'Error', text: ' placed order ', correlationId: ' a1b2c3d4-order ' }, NOW);
		expect(full.get('level')).toBe('Error');
		expect(full.get('text')).toBe('placed order');
		expect(full.get('correlationId')).toBe('a1b2c3d4-order');
	});

	it('makes the path of the page, with the cursor when reading further', () => {
		expect(logsPath({ ...NO_LOG_FILTER, range: 'custom' }, NOW)).toBe('/logs');
		const next = new URL(logsPath({ ...NO_LOG_FILTER, range: '15m' }, NOW, '1793534340000_42'), 'https://admin.windlet.example');
		expect(next.pathname).toBe('/logs');
		expect(next.searchParams.get('after')).toBe('1793534340000_42');
		expect(next.searchParams.get('from')).toBe('2026-11-01T11:45:00.000Z');
	});
});

describe('how many lines a read asks for', () => {
	it('asks for 50 lines unless the page shows more, and then for the page', () => {
		expect(LOG_READ_SIZE).toBe(50);
		expect(logsPath(NO_LOG_FILTER, NOW, null, 10)).toBe(logsPath(NO_LOG_FILTER, NOW));
		expect(new URL(logsPath(NO_LOG_FILTER, NOW, null, 50), 'https://a.example').searchParams.get('limit')).toBeNull();
		expect(new URL(logsPath(NO_LOG_FILTER, NOW, '1_2', 100), 'https://a.example').searchParams.get('limit')).toBe('100');
	});
});

describe('the table past its first page', () => {
	it('holds the table once the reader leaves the first page, and changes nothing on it', () => {
		const table = { ...EMPTY_TABLE, lines: [] };
		expect(heldPast(table, 2).readFurther).toBe(true);
		expect(heldPast(table, 1)).toBe(table);
		const held = { ...table, readFurther: true };
		expect(heldPast(held, 3)).toBe(held);
	});
});

describe('narrowing by service', () => {
	it('keeps a service, and picking it again lets it go', () => {
		const kept = onlyService(NO_LOG_FILTER, 'api');
		expect(kept.service).toEqual(['api']);
		expect(onlyService(kept, 'market').service).toEqual(['api', 'market']);
		expect(onlyService(kept, 'api').service).toEqual([]);
	});

	it('leaves a service out, and leaving it out again brings it back', () => {
		const out = leaveOutService(NO_LOG_FILTER, 'telemetry');
		expect(out.excludeService).toEqual(['telemetry']);
		expect(leaveOutService(out, 'telemetry').excludeService).toEqual([]);
	});

	it('never holds a service both kept and left out', () => {
		const kept = onlyService(NO_LOG_FILTER, 'api');
		const out = leaveOutService(kept, 'api');
		expect(out).toMatchObject({ service: [], excludeService: ['api'] });
		expect(onlyService(out, 'api')).toMatchObject({ service: ['api'], excludeService: [] });
	});

	it('shows a chip for each narrowing, the left-out ones marked, and clearing one drops it from either list', () => {
		const filter = leaveOutService(onlyService(NO_LOG_FILTER, 'api'), 'telemetry');
		expect(serviceChips(filter)).toEqual([
			{ name: 'api', out: false },
			{ name: 'telemetry', out: true }
		]);
		expect(serviceChips(dropService(dropService(filter, 'api'), 'telemetry'))).toEqual([]);
	});
});

describe('the error share', () => {
	it('says the share truthfully, however small', () => {
		expect(errorShareLabel(0, 0)).toBe('0%');
		expect(errorShareLabel(100, 0)).toBe('0%');
		expect(errorShareLabel(5000, 1)).toBe('<0.1%');
		expect(errorShareLabel(1000, 25)).toBe('2.5%');
		expect(errorShareLabel(100, 25)).toBe('25%');
		expect(errorShareLabel(10, 10)).toBe('100%');
	});

	it('draws no arc for no error, and a sliver for one error among thousands', () => {
		expect(errorArc(100, 0, 264)).toBe(0);
		expect(errorArc(100_000, 1, 264)).toBe(2);
		expect(errorArc(100, 50, 264)).toBe(132);
	});
});

describe('the table of lines', () => {
	const first = { lines: [line('newest')], after: '1_1' };
	const fresher = { lines: [line('newer still')], after: '2_2' };

	it('takes each read while nobody is reading it', () => {
		const table = withRead(withRead(EMPTY_TABLE, first), fresher);
		expect(table.lines.map((l) => l.message)).toEqual(['newer still']);
		expect(table.after).toBe('2_2');
		expect(tableHeld(table)).toBe(false);
	});

	it('holds still once a line is open, and moves again when it is closed', () => {
		const open = toggledLine(withRead(EMPTY_TABLE, first), 'a');
		expect(tableHeld(open)).toBe(true);
		expect(withRead(open, fresher).lines.map((l) => l.message)).toEqual(['newest']);
		const closed = toggledLine(open, 'a');
		expect(tableHeld(closed)).toBe(false);
		expect(withRead(closed, fresher).lines.map((l) => l.message)).toEqual(['newer still']);
	});

	it('moves the open line rather than opening two', () => {
		expect(toggledLine(toggledLine(EMPTY_TABLE, 'a'), 'b').open).toBe('b');
	});

	it('holds still once a person reads further, from the moment they ask', () => {
		const asked = readingFurther(withRead(EMPTY_TABLE, first));
		expect(withRead(asked, fresher).lines.map((l) => l.message)).toEqual(['newest']);
		const older = withOlder(asked, { lines: [line('older')], after: null });
		expect(older.lines.map((l) => l.message)).toEqual(['newest', 'older']);
		expect(older.after).toBeNull();
		expect(withRead(older, fresher).lines.map((l) => l.message)).toEqual(['newest', 'older']);
	});

	it('lets go on a new filter or a refresh, and the next read takes the table from the top', () => {
		const held = toggledLine(withOlder(withRead(EMPTY_TABLE, first), { lines: [line('older')], after: null }), 'a');
		const free = released(held);
		expect(tableHeld(free)).toBe(false);
		expect(free.open).toBeNull();
		expect(withRead(free, fresher).lines.map((l) => l.message)).toEqual(['newer still']);
	});

	it('keys two identical lines apart', () => {
		expect(lineKey(line('same'), 0)).not.toBe(lineKey(line('same'), 1));
	});
});

describe('the clock of a line and a bucket', () => {
	it('shows a line to the second', () => {
		expect(lineTime('2026-11-01T11:59:07Z', 'en-GB')).toContain(':07');
	});

	it('labels a minute bucket by its time and a 30 minute bucket with its day', () => {
		expect(bucketLabel('2026-11-01T11:59:00Z', '1m', 'en-GB')).not.toContain('Nov');
		expect(bucketLabel('2026-11-01T11:30:00Z', '30m', 'en-GB')).toContain('Nov');
	});

	it('says a bucket in words, one line as one line', () => {
		const at = '2026-11-01T11:30:00Z';
		expect(bucketTip({ at, lines: 1, errors: 0 }, '1m', 'en-GB')).toMatch(/: 1 line, 0 errors$/);
		expect(bucketTip({ at, lines: 1200, errors: 1 }, '1m', 'en-GB')).toMatch(/: 1,200 lines, 1 error$/);
	});
});

describe('the order of the lines', () => {
	it('sends nothing for the newest first, and both for anything else', () => {
		expect([...toParams(NO_LOG_FILTER, NOW).keys()]).toEqual(['from']);
		const oldest = toParams({ ...NO_LOG_FILTER, order: 'asc' }, NOW);
		expect([oldest.get('sort'), oldest.get('order')]).toEqual(['at', 'asc']);
		const service = toParams({ ...NO_LOG_FILTER, sort: 'service', order: 'desc' }, NOW);
		expect([service.get('sort'), service.get('order')]).toEqual(['service', 'desc']);
	});

	it('starts a column from its first value and the time from the newest, and a second click turns it round', () => {
		const service = orderBy(NO_LOG_FILTER, 'service');
		expect([service.sort, service.order]).toEqual(['service', 'asc']);
		expect(orderBy(service, 'service').order).toBe('desc');
		const back = orderBy(service, 'at');
		expect([back.sort, back.order]).toEqual(['at', 'desc']);
		expect(orderBy(NO_LOG_FILTER, 'at').order).toBe('asc');
	});
});

describe('the cloud of services', () => {
	it('stays in name order whatever the counts, so a refresh moves no word', () => {
		const cloud = serviceCloud([{ name: 'pricing', count: 900 }, { name: 'api', count: 1 }]);
		expect(cloud.map((s) => s.name)).toEqual(['api', 'pricing']);
	});

	it('sizes a word on a log scale, the quietest still readable and the busiest the largest', () => {
		expect(wordRem(0, 1000)).toBe(0.8);
		expect(wordRem(1000, 1000)).toBeCloseTo(1.7);
		expect(wordRem(10, 1000)).toBeGreaterThan(1.1);
		expect(wordRem(0, 0)).toBe(0.8);
	});

	it('says a count short', () => {
		expect(compactCount(1200, 'en-US')).toBe('1.2K');
	});
});

describe('the levels', () => {
	const ALL = [{ name: 'Information', count: 7 }, { name: 'Error', count: 2 }];

	it('keeps the levels the filter takes in place, a level with no line at zero', () => {
		expect(levelRows(ALL, '').map((r) => [r.name, r.count, r.chosen])).toEqual([['Information', 7, false], ['Warning', 0, false], ['Error', 2, false]]);
	});

	it('has no count for a level not chosen while another is, and a chosen one with no line is zero', () => {
		expect(levelRows([{ name: 'Error', count: 2 }], 'Error').map((r) => [r.name, r.count, r.chosen])).toEqual([['Information', null, false], ['Warning', null, false], ['Error', 2, true]]);
		expect(levelRows([], 'Warning').find((r) => r.name === 'Warning')?.count).toBe(0);
	});

	it('takes Critical to the filter that holds it, and a level the filter cannot ask for to none', () => {
		expect(levelFilterOf('Critical')).toBe('Error');
		expect(levelFilterOf('Debug')).toBe('');
		const rows = levelRows([{ name: 'Error', count: 1 }, { name: 'Critical', count: 1 }], 'Error');
		expect(rows.filter((r) => r.chosen).map((r) => r.name)).toEqual(['Error', 'Critical']);
	});
});

describe('the timeline', () => {
	it('rounds its ceiling above the busiest bucket, and an empty window still has a scale', () => {
		expect(timelineScale([120, 620, 40])).toEqual({ ceiling: 800, ticks: [0, 200, 400, 600, 800] });
		expect(timelineScale([]).ceiling).toBe(1);
	});

	it('draws a line through the points, and one point in the middle', () => {
		expect(timelinePath([0, 10, 5], 10, 200, 100)).toBe('M0,100 L100,0 L200,50');
		expect(timelinePath([5], 10, 200, 100)).toBe('M100,50 L100,50');
	});

	it('labels the ends and spreads the rest', () => {
		expect(tickIndexes(61, 3)).toEqual([0, 30, 60]);
		expect(tickIndexes(2, 5)).toEqual([0, 1]);
		expect(tickIndexes(0, 5)).toEqual([]);
	});
});

describe('a lone point on the timeline', () => {
	it('goes on to itself, because a path of one move draws nothing', () => {
		expect(timelinePath([3], 3, 100, 100)).toBe('M50,0 L50,0');
		expect(timelinePath([3, 0], 3, 100, 100)).toBe('M0,0 L100,100');
	});
});

describe('the first answer to a filter', () => {
	it('takes the table from a line opened on what it replaces, where a later read leaves it held', () => {
		const old = { ...EMPTY_TABLE, lines: [], open: 'a line', after: null };
		const answer = { lines: [], after: 'next' };
		expect(withRead(old, answer).after).toBeNull();
		const first = withFirstRead(old, answer);
		expect(first.after).toBe('next');
		expect(first.open).toBeNull();
	});
});

describe('the bucket under the pointer', () => {
	it('finds the column, and none off the plot or on an empty one', () => {
		expect(bucketAt(0, 600, 61)).toBe(0);
		expect(bucketAt(304, 600, 61)).toBe(30);
		expect(bucketAt(306, 600, 61)).toBe(31);
		expect(bucketAt(600, 600, 61)).toBe(60);
		expect(bucketAt(601, 600, 61)).toBeNull();
		expect(bucketAt(-1, 600, 61)).toBeNull();
		expect(bucketAt(10, 600, 0)).toBeNull();
		expect(bucketAt(10, 0, 60)).toBeNull();
	});
});
