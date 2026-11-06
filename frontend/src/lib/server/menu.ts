import type { RequestEvent } from '@sveltejs/kit';
import type { CommandAccepted, MenuCompute, MenuFilter, MenuOffer, MenuOffers, OffersAnswer, SetFilter, SetOffer, SetOffersData } from '#lib/apiTypes.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { COMPUTE_APIS, DESCRIPTION_MOST, DEVICE_NAME_MOST, DEVICE_NAMES_MOST, droppedOf, LIST_MOST, MODEL_MOST } from '#lib/menuView.js';
import { FetchError } from './fetchTyped';
import { mockOffers, mockSetOffers } from './mockWorld';
import { apiErrorText, proxyQueries, refusalOf } from './proxy';
import { sanitiseText } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { NO_CURRENCY } from './settings';
import { getApiOrigin, isMockMode, json } from './utils';

const SET_TIMEOUT_MS = 30_000;
const SET = { type: 'SetOffers', dataschema: 'set-offers/1.0' } as const;
export const MENU_UNCONFIRMED = 'The menu was sent, and its answer did not come back in time: it is read again.';
const ID_MOST = 64;
const VERSION_MOST = 32;

const number = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const bytes = (n: unknown): number | null => (typeof n === 'number' && Number.isSafeInteger(n) ? n : null);
const computeOf = (c: MenuCompute | null | undefined): MenuCompute => ({ api: sanitiseText(c?.api, 16), version: sanitiseText(c?.version, VERSION_MOST) || null });

export function menuOf(answer: OffersAnswer): MenuOffers {
	return {
		currency: sanitiseText(answer.currency, 8) || NO_CURRENCY,
		offers: answer.offers.map(
			(o): MenuOffer => ({
				id: sanitiseText(o.id, ID_MOST),
				model: sanitiseText(o.model, MODEL_MOST),
				title: sanitiseText(o.title, 160),
				description: sanitiseText(o.description, DESCRIPTION_MOST) || null,
				device_names: (o.device_names ?? []).map((n) => sanitiseText(n, DEVICE_NAME_MOST)).filter(Boolean),
				memory_bytes: number(o.memory_bytes),
				compute: computeOf(o.compute),
				host_memory_bytes: bytes(o.host_memory_bytes),
				disk_bytes: bytes(o.disk_bytes),
				price_per_second: number(o.price_per_second),
				price_per_hour: number(o.price_per_hour),
				cards: number(o.cards)
			})
		),
		filters: answer.filters.map(
			(f): MenuFilter => ({
				id: sanitiseText(f.id, ID_MOST),
				description: sanitiseText(f.description, DESCRIPTION_MOST) || null,
				memory_bytes: number(f.memory_bytes),
				compute: computeOf(f.compute),
				host_memory_bytes: bytes(f.host_memory_bytes),
				disk_bytes: bytes(f.disk_bytes),
				offers: (f.offers ?? []).map((id) => sanitiseText(id, ID_MOST)),
				price_per_second: { low: number(f.price_per_second?.low), high: number(f.price_per_second?.high) },
				price_per_hour: { low: number(f.price_per_hour?.low), high: number(f.price_per_hour?.high) }
			})
		),
		offers_set_at: answer.offers_set?.set_at ?? null,
		filters_set_at: answer.filters_set?.set_at ?? null,
		unsold: (answer.unsold ?? []).map((u) => ({ device_name: sanitiseText(u.device_name, DEVICE_NAME_MOST), cards: number(u.cards) })).filter((u) => u.device_name)
	};
}

export function readMenu(event: RequestEvent): Promise<Response> {
	return proxyQueries<MenuOffers>(event, { read: async (run) => menuOf(await run<OffersAnswer>('get-offers')), mock: () => menuOf(mockOffers()) });
}

type Fields = Record<string, unknown>;

function text(o: Fields, name: string, most: number, required: boolean): string | undefined | null {
	const v = o[name];
	if (v === undefined) return required ? null : undefined;
	if (typeof v !== 'string' || !v.isWellFormed()) return null;
	const clean = sanitiseText(v, most + 1);
	if (clean.length > most || (required && !clean)) return null;
	return clean || undefined;
}

function whole(o: Fields, name: string, least: number, required: boolean): number | undefined | null {
	const v = o[name];
	if (v === undefined) return required ? null : undefined;
	return typeof v === 'number' && Number.isSafeInteger(v) && v >= least ? v : null;
}

const known = (o: Fields, names: string[]) => Object.keys(o).every((k) => names.includes(k));

const OFFER_FIELDS = ['Id', 'Model', 'Description', 'DeviceNames', 'MemoryBytes', 'ComputeApi', 'ComputeVersion', 'HostMemoryBytes', 'DiskBytes', 'PricePerSecond'];
const FILTER_FIELDS = ['Id', 'Description', 'MemoryBytes', 'ComputeApi', 'ComputeVersion', 'HostMemoryBytes', 'DiskBytes'];

function floorsOf(o: Fields): Omit<SetFilter, 'Id' | 'Description'> | null {
	const memory = whole(o, 'MemoryBytes', 1, true);
	const api = o.ComputeApi;
	const version = text(o, 'ComputeVersion', VERSION_MOST, false);
	const host = whole(o, 'HostMemoryBytes', 0, false);
	const disk = whole(o, 'DiskBytes', 0, false);
	if (memory == null || typeof api !== 'string' || !(COMPUTE_APIS as string[]).includes(api) || version === null || host === null || disk === null) return null;
	return { MemoryBytes: memory, ComputeApi: api as SetFilter['ComputeApi'], ...(version ? { ComputeVersion: version } : {}), ...(host !== undefined ? { HostMemoryBytes: host } : {}), ...(disk !== undefined ? { DiskBytes: disk } : {}) };
}

function offerOf(value: unknown): SetOffer | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const o = value as Fields;
	if (!known(o, OFFER_FIELDS)) return null;
	const id = text(o, 'Id', ID_MOST, true);
	const model = text(o, 'Model', MODEL_MOST, true);
	const description = text(o, 'Description', DESCRIPTION_MOST, false);
	const floors = floorsOf(o);
	const names = Array.isArray(o.DeviceNames) ? o.DeviceNames.map((n) => (typeof n === 'string' && n.isWellFormed() ? sanitiseText(n, DEVICE_NAME_MOST + 1) : '')) : null;
	const price = o.PricePerSecond;
	if (!id || !model || description === null || !floors || !names || names.length < 1 || names.length > DEVICE_NAMES_MOST || names.some((n) => !n || n.length > DEVICE_NAME_MOST)) return null;
	if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 1) return null;
	return { Id: id, Model: model, ...(description ? { Description: description } : {}), DeviceNames: names, ...floors, PricePerSecond: price };
}

function filterOf(value: unknown): SetFilter | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
	const o = value as Fields;
	if (!known(o, FILTER_FIELDS)) return null;
	const id = text(o, 'Id', ID_MOST, true);
	const description = text(o, 'Description', DESCRIPTION_MOST, false);
	const floors = floorsOf(o);
	if (!id || description === null || !floors) return null;
	return { Id: id, ...(description ? { Description: description } : {}), ...floors };
}

function listOf<T>(value: unknown, of: (v: unknown) => T | null, least: number): T[] | null | undefined {
	if (value === undefined) return undefined;
	if (!Array.isArray(value) || value.length < least || value.length > LIST_MOST) return null;
	const items = value.map(of);
	return items.every((i): i is T => i !== null) ? items : null;
}

export function requestedMenu(body: unknown): SetOffersData | null {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
	const o = body as Fields;
	if (!known(o, ['Offers', 'Filters'])) return null;
	const offers = listOf(o.Offers, offerOf, 1);
	const filters = listOf(o.Filters, filterOf, 0);
	if (offers === null || filters === null || (offers === undefined && filters === undefined)) return null;
	return { ...(offers ? { Offers: offers } : {}), ...(filters ? { Filters: filters } : {}) };
}

export async function setMenu(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const wanted = requestedMenu(await event.request.json().catch(() => null));
	if (!wanted) return json({ error: 'Send the offers, the filters or both, each as the whole list set-offers takes.' }, 400);
	if (isMockMode()) {
		const refused = mockSetOffers(wanted, event.locals.subject ?? '');
		return refused ? json({ error: refused }, 400) : json({ id: crypto.randomUUID(), correlationId: 'platform-001' }, 201);
	}
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const accepted = (await sendCloudEventCommand(event, createCloudEvent({ source: 'windlet-ui-admin', ...SET, payload: { ...wanted } }), SET_TIMEOUT_MS)) as (Partial<CommandAccepted> & { answer?: { dropped?: unknown } }) | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? null, dropped: droppedOf(accepted?.answer?.dropped) }, 201);
	} catch (err) {
		console.error(`[menu] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
		if (err instanceof FetchError && err.status === 504) return json({ error: MENU_UNCONFIRMED, unconfirmed: true }, 503);
		if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err), unconfirmed: true }, 503);
		return refusalOf(err, event.cookies.get('hanko'));
	}
}
