import type { RequestEvent } from '@sveltejs/kit';
import type { FleetNodeDetail, FleetNodes, LogLinesAnswer, LogsAnswer, LogSummary } from '#lib/apiTypes.js';
import { isNodeId } from '#lib/ids.js';
import { LOG_TEXT_MAX } from '#lib/logFilter.js';
import { mockFleetNode, mockFleetNodes, mockLogs } from './mockData';
import { proxyQueries, proxyRead } from './proxy';
import { sanitiseText } from './sanitise';
import type { QueryParams } from './surface';
import { json } from './utils';

const LOG_FILTERS = ['from', 'to', 'service', 'excludeService', 'level', 'correlationId'] as const;
const LOG_PAGE_SIZE = 50;

function logFiltersOf(search: URLSearchParams): QueryParams {
	const filters: QueryParams = {};
	for (const name of LOG_FILTERS) filters[name] = search.get(name) ?? undefined;
	filters.text = sanitiseText(search.get('text'), LOG_TEXT_MAX);
	return filters;
}

export function readFleet(event: RequestEvent): Promise<Response> {
	return proxyRead<FleetNodes>(event, { query: 'get-fleet', mock: () => mockFleetNodes() });
}

export function readFleetNode(event: RequestEvent): Promise<Response> {
	const node = event.params.node;
	if (!isNodeId(node)) return Promise.resolve(json({ error: 'Not found.' }, 404));
	return proxyRead<FleetNodeDetail>(event, { query: 'get-fleet-node', params: { node }, mock: () => mockFleetNode(node) });
}

export function readLogs(event: RequestEvent): Promise<Response> {
	const filters = logFiltersOf(event.url.searchParams);
	const after = event.url.searchParams.get('after') ?? undefined;
	const sort = event.url.searchParams.get('sort') ?? undefined;
	const order = event.url.searchParams.get('order') ?? undefined;
	return proxyQueries<LogsAnswer>(event, {
		read: async (run) => {
			const [page, summary] = await Promise.all([
				run<LogLinesAnswer>('list-log-lines', { ...filters, limit: String(LOG_PAGE_SIZE), after, sort, order }),
				after ? Promise.resolve(null) : run<LogSummary>('get-log-summary', filters)
			]);
			return { summary, lines: page.lines, after: page.after };
		},
		mock: () => mockLogs({ ...filters, sort, order }, LOG_PAGE_SIZE, after)
	});
}
