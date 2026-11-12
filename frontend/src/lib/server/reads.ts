import type { RequestEvent } from '@sveltejs/kit';
import type { FleetNodeDetail, FleetNodes, LogLinesAnswer, LogsAnswer, LogSummary, SiteAnalytics, SiteAnalyticsAnswer } from '#lib/apiTypes.js';
import { isNodeId } from '#lib/ids.js';
import { LOG_TEXT_MAX, logReadSize } from '#lib/logFilter.js';
import { pageSizeOf } from '#lib/paging.js';
import { windowOf } from '#lib/visitorsView.js';
import { FetchError } from './fetchTyped';
import { mockFleetNode, mockFleetNodes, mockLogs } from './mockData';
import { proxyQueries, proxyRead } from './proxy';
import { sanitiseText } from './sanitise';
import type { QueryParams } from './surface';
import { json } from './utils';

const LOG_FILTERS = ['from', 'to', 'service', 'excludeService', 'level', 'correlationId'] as const;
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
	const limit = logReadSize(pageSizeOf(event.url.searchParams.get('limit')));
	return proxyQueries<LogsAnswer>(event, {
		read: async (run) => {
			const [page, summary] = await Promise.all([
				run<LogLinesAnswer>('list-log-lines', { ...filters, limit: String(limit), after, sort, order }),
				after ? Promise.resolve(null) : run<LogSummary>('get-log-summary', filters)
			]);
			return { summary, lines: page.lines, after: page.after };
		},
		mock: () => mockLogs({ ...filters, sort, order }, limit, after)
	});
}

export function readSiteAnalytics(event: RequestEvent): Promise<Response> {
	const days = windowOf(event.url.searchParams.get('days'));
	return proxyQueries<SiteAnalyticsAnswer>(event, {
		read: async (run) => {
			try {
				return { configured: true, ...(await run<Omit<SiteAnalytics, 'configured'>>('get-site-analytics', { days: String(days) })) };
			} catch (err) {
				if (err instanceof FetchError && err.status === 404) return { configured: false };
				throw err;
			}
		},
		mock: () => ({ configured: false })
	});
}
