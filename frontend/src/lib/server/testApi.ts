import { vi } from 'vitest';

const queries = (service: string) => ({
	name: 'io.best.agents.queries',
	version: '0.9.19',
	service,
	endpoints: [
		{ method: 'GET', path: '/queries' },
		{ method: 'GET', path: '/queries/{schema}/{version}' },
		{ method: 'GET', path: '/queries/{schema}' }
	]
});

export const rootManifest = (origin: string) => ({
	best: {
		version: '0.9.19',
		authentication: { type: 'apiKey', in: 'header', scheme: 'X-Api-Key', tokenUrl: `${origin}/api/best/auth/token`, deviceAuthorizationUrl: `${origin}/api/best/auth/device` },
		services: {
			'io.windlet.platform': { version: '0.9.19', http: { endpoint: `${origin}/api/best/tenants` } }
		},
		capabilities: [],
		tenants: { manifest: `${origin}/.well-known/best/{tenantId}` }
	}
});

export const tenantManifest = (origin: string, tenant: string) => ({
	best: {
		version: '0.9.19',
		services: { 'io.windlet.platform': { version: '0.9.19', http: { endpoint: `${origin}/api/best/tenants/${tenant}` } } },
		capabilities: [
			{
				name: 'io.best.agents.commands',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/commands' },
					{ method: 'POST', path: '/commands' },
					{ method: 'GET', path: '/commands/{schema}/{version}' }
				]
			},
			queries('io.windlet.platform'),
			{
				name: 'io.best.agents.workflows',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/workflows' },
					{ method: 'GET', path: '/workflows/{id}' }
				]
			},
			{
				name: 'io.best.agents.events',
				version: '0.9.19',
				service: 'io.windlet.platform',
				endpoints: [
					{ method: 'GET', path: '/events' },
					{ method: 'GET', path: '/events/stream' }
				],
				push: { sse: true }
			}
		]
	}
});

export const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export function serving(routes: Record<string, () => Response | Promise<Response>>) {
	return vi.fn(async (url: string, _init?: RequestInit) => (await routes[url]?.()) ?? answer(404, { error: { code: 'NOT_FOUND', message: 'No such page.' } }));
}

export function servingApi(origin: string, tenant: string, routes: Record<string, () => Response | Promise<Response>> = {}) {
	return serving({
		[`${origin}/.well-known/best`]: () => answer(200, rootManifest(origin)),
		[`${origin}/.well-known/best/${tenant}`]: () => answer(200, tenantManifest(origin, tenant)),
		...routes
	});
}

export const asFetch = (f: ReturnType<typeof serving>) => f as unknown as typeof fetch;
