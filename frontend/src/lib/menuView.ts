import type { MenuFilter, MenuOffer, MenuOffers, OfferComputeApi, SetFilter, SetOffer, SetOffersData, UnsoldDevice } from './apiTypes';
import type { AdminFact, NodeReadings } from './adminEvents';

export const GIB = 1024 ** 3;
export const OFFERS_WARNING = 'The menu changes for every account at once: an offer left out can no longer be ordered, and a new price holds for every order queued from then on.';
export const MENU_OFFERS = 'menu.offers';
export const MENU_FILTERS = 'menu.filters';
export const COMPUTE_APIS: OfferComputeApi[] = ['cuda', 'rocm'];
export const LIST_MOST = 64;
export const DEVICE_NAMES_MOST = 16;
export const DEVICE_NAME_MOST = 128;
export const MODEL_MOST = 64;
export const DESCRIPTION_MOST = 500;
export const ID_SHAPE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const VERSION_SHAPE = /^[0-9]+(\.[0-9]+){0,2}$/;
const SECONDS_AN_HOUR = 3600;
const PER_SECOND_MOST = 1;

export function isMenuFact(fact: AdminFact): boolean {
	return fact.type === 'PlatformSettingSet' && (fact.name === MENU_OFFERS || fact.name === MENU_FILTERS);
}

export function isCardsFact(fact: AdminFact): boolean {
	return isMenuFact(fact) || fact.type === 'NodeRegistered' || fact.type === 'NodeStatusChanged' || fact.type === 'NodeStateChanged';
}

export function deviceNamesOf(readings: Record<string, NodeReadings>): string {
	return Object.keys(readings)
		.sort()
		.map((node) => `${node}:${readings[node]!.devices.map((d) => d.name.trim().toLowerCase()).sort().join(',')}`)
		.join('|');
}

export function isOffersFact(fact: AdminFact): boolean {
	return fact.type === 'PlatformSettingSet' && fact.name === MENU_OFFERS;
}

export interface OfferDraft {
	key: string;
	id: string;
	model: string;
	description: string;
	deviceNames: string[];
	memory: string;
	hostMemory: string;
	disk: string;
	computeApi: string;
	computeVersion: string;
	pricePerHour: string;
	cards: number;
	held: MenuOffer | null;
}

export interface FilterDraft {
	key: string;
	id: string;
	description: string;
	memory: string;
	hostMemory: string;
	disk: string;
	computeApi: string;
	computeVersion: string;
	held: MenuFilter | null;
}

export interface MenuDrafts {
	offers: OfferDraft[];
	filters: FilterDraft[];
}

export function gibText(bytes: number | null): string {
	return bytes === null ? '' : String(Math.round((bytes / GIB) * 100) / 100);
}

export function hourText(perHour: number): string {
	return String(Math.round(perHour * 1_000_000) / 1_000_000);
}

export function draftsOf(menu: Pick<MenuOffers, 'offers' | 'filters'>): MenuDrafts {
	return {
		offers: menu.offers.map((o, i) => ({
			key: `offer:${i}:${o.id}`,
			id: o.id,
			model: o.model,
			description: o.description ?? '',
			deviceNames: [...o.device_names],
			memory: gibText(o.memory_bytes),
			hostMemory: gibText(o.host_memory_bytes),
			disk: gibText(o.disk_bytes),
			computeApi: o.compute.api.toLowerCase(),
			computeVersion: o.compute.version ?? '',
			pricePerHour: hourText(o.price_per_hour),
			cards: o.cards,
			held: o
		})),
		filters: menu.filters.map((f, i) => ({
			key: `filter:${i}:${f.id}`,
			id: f.id,
			description: f.description ?? '',
			memory: gibText(f.memory_bytes),
			hostMemory: gibText(f.host_memory_bytes),
			disk: gibText(f.disk_bytes),
			computeApi: f.compute.api.toLowerCase(),
			computeVersion: f.compute.version ?? '',
			held: f
		}))
	};
}

export function newOffer(key: string): OfferDraft {
	return { key, id: '', model: '', description: '', deviceNames: [], memory: '', hostMemory: '', disk: '', computeApi: 'cuda', computeVersion: '', pricePerHour: '', cards: 0, held: null };
}

export function newFilter(key: string): FilterDraft {
	return { key, id: '', description: '', memory: '', hostMemory: '', disk: '', computeApi: 'cuda', computeVersion: '', held: null };
}

const offerFields = (d: OfferDraft) => [d.id, d.model, d.description, d.deviceNames, d.memory, d.hostMemory, d.disk, d.computeApi, d.computeVersion, d.pricePerHour];
const filterFields = (d: FilterDraft) => [d.id, d.description, d.memory, d.hostMemory, d.disk, d.computeApi, d.computeVersion];

export function offersChanged(drafts: MenuDrafts, base: MenuDrafts): boolean {
	return JSON.stringify(drafts.offers.map(offerFields)) !== JSON.stringify(base.offers.map(offerFields));
}

export function filtersChanged(drafts: MenuDrafts, base: MenuDrafts): boolean {
	return JSON.stringify(drafts.filters.map(filterFields)) !== JSON.stringify(base.filters.map(filterFields));
}

export type Errors = Record<string, string>;

type Parsed<T> = { value: T; errors: Errors };

function bytesOf(field: string, text: string, held: number | null | undefined, least: number, errors: Errors): number | null {
	const trimmed = text.trim();
	if (held !== undefined && trimmed === gibText(held)) return held;
	if (!trimmed) {
		if (least > 0) errors[field] = 'Enter a number of GiB.';
		return null;
	}
	if (!/^\d+(\.\d+)?$/.test(trimmed)) {
		errors[field] = 'Enter a number of GiB.';
		return null;
	}
	const bytes = Math.round(Number(trimmed) * GIB);
	if (!Number.isSafeInteger(bytes) || bytes < least) {
		errors[field] = least > 0 ? 'Enter more than 0 GiB.' : 'Enter a number of GiB.';
		return null;
	}
	return bytes;
}

function computeOf(api: string, version: string, errors: Errors): { api: OfferComputeApi | null; version: string | undefined } {
	const lowered = api.trim().toLowerCase();
	const known = (COMPUTE_APIS as string[]).includes(lowered) ? (lowered as OfferComputeApi) : null;
	if (!known) errors.computeApi = 'Choose CUDA or ROCm.';
	const v = version.trim();
	if (v && !VERSION_SHAPE.test(v)) errors.computeVersion = 'Enter a version such as 12 or 12.8.';
	return { api: known, version: v || undefined };
}

function idOf(id: string, errors: Errors): string {
	const trimmed = id.trim();
	if (!ID_SHAPE.test(trimmed)) errors.id = 'Lowercase letters, digits and hyphens, starting with a letter or a digit, at most 64.';
	return trimmed;
}

function descriptionOf(text: string, errors: Errors): string | undefined {
	const trimmed = text.trim();
	if (trimmed.length > DESCRIPTION_MOST) errors.description = `At most ${DESCRIPTION_MOST} characters.`;
	return trimmed || undefined;
}

export function perSecondOf(text: string, held: MenuOffer | null, errors: Errors): number | null {
	const trimmed = text.trim();
	if (held && trimmed === hourText(held.price_per_hour)) return held.price_per_second;
	if (!/^\d+(\.\d+)?$/.test(trimmed)) {
		errors.pricePerHour = 'Enter the price for an hour.';
		return null;
	}
	const perSecond = Math.round((Number(trimmed) / SECONDS_AN_HOUR) * 1e12) / 1e12;
	if (perSecond > PER_SECOND_MOST) {
		errors.pricePerHour = `At most ${SECONDS_AN_HOUR} an hour.`;
		return null;
	}
	return perSecond;
}

export function parseOffer(d: OfferDraft): Parsed<SetOffer | null> {
	const errors: Errors = {};
	const id = idOf(d.id, errors);
	const model = d.model.trim();
	if (!model) errors.model = 'Enter the model as a renter reads it.';
	else if (model.length > MODEL_MOST) errors.model = `At most ${MODEL_MOST} characters.`;
	const description = descriptionOf(d.description, errors);
	const names = d.deviceNames.map((n) => n.trim()).filter(Boolean);
	if (names.length === 0) errors.deviceNames = 'Name at least one device the nodes report.';
	else if (names.length > DEVICE_NAMES_MOST) errors.deviceNames = `At most ${DEVICE_NAMES_MOST} device names.`;
	else if (names.some((n) => n.length > DEVICE_NAME_MOST)) errors.deviceNames = `A device name holds at most ${DEVICE_NAME_MOST} characters.`;
	const memory = bytesOf('memory', d.memory, d.held?.memory_bytes, 1, errors);
	const hostMemory = bytesOf('hostMemory', d.hostMemory, d.held?.host_memory_bytes, 0, errors);
	const disk = bytesOf('disk', d.disk, d.held?.disk_bytes, 0, errors);
	const compute = computeOf(d.computeApi, d.computeVersion, errors);
	const price = perSecondOf(d.pricePerHour, d.held, errors);
	if (Object.keys(errors).length > 0 || memory === null || compute.api === null || price === null) return { value: null, errors };
	return {
		value: {
			Id: id,
			Model: model,
			...(description ? { Description: description } : {}),
			DeviceNames: names,
			MemoryBytes: memory,
			ComputeApi: compute.api,
			...(compute.version ? { ComputeVersion: compute.version } : {}),
			...(hostMemory !== null ? { HostMemoryBytes: hostMemory } : {}),
			...(disk !== null ? { DiskBytes: disk } : {}),
			PricePerSecond: price
		},
		errors
	};
}

export function parseFilter(d: FilterDraft): Parsed<SetFilter | null> {
	const errors: Errors = {};
	const id = idOf(d.id, errors);
	const description = descriptionOf(d.description, errors);
	const memory = bytesOf('memory', d.memory, d.held?.memory_bytes, 1, errors);
	const hostMemory = bytesOf('hostMemory', d.hostMemory, d.held?.host_memory_bytes, 0, errors);
	const disk = bytesOf('disk', d.disk, d.held?.disk_bytes, 0, errors);
	const compute = computeOf(d.computeApi, d.computeVersion, errors);
	if (Object.keys(errors).length > 0 || memory === null || compute.api === null) return { value: null, errors };
	return {
		value: {
			Id: id,
			...(description ? { Description: description } : {}),
			MemoryBytes: memory,
			ComputeApi: compute.api,
			...(compute.version ? { ComputeVersion: compute.version } : {}),
			...(hostMemory !== null ? { HostMemoryBytes: hostMemory } : {}),
			...(disk !== null ? { DiskBytes: disk } : {})
		},
		errors
	};
}

export function versionAtLeast(offered: string | null | undefined, wanted: string | null | undefined): boolean {
	if (!wanted?.trim()) return true;
	if (!offered?.trim()) return false;
	const part = (p: string) => (/^\d+$/.test(p.trim()) ? Number(p) : -1);
	const have = offered.split('.').map(part);
	const need = wanted.split('.').map(part);
	if (have.some((n) => n < 0) || need.some((n) => n < 0)) return false;
	for (let i = 0; i < Math.max(have.length, need.length); i++) {
		const h = have[i] ?? 0;
		const n = need[i] ?? 0;
		if (h !== n) return h > n;
	}
	return true;
}

const ordinal = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function accepts(filter: SetFilter, offers: SetOffer[]): SetOffer[] {
	return offers
		.filter(
			(o) =>
				o.MemoryBytes >= filter.MemoryBytes &&
				o.ComputeApi.toLowerCase() === filter.ComputeApi.toLowerCase() &&
				versionAtLeast(o.ComputeVersion, filter.ComputeVersion) &&
				(o.HostMemoryBytes ?? 0) >= (filter.HostMemoryBytes ?? 0) &&
				(o.DiskBytes ?? 0) >= (filter.DiskBytes ?? 0)
		)
		.sort((a, b) => a.PricePerSecond - b.PricePerSecond || ordinal(a.Id, b.Id));
}

export function hourRange(offers: SetOffer[]): { low: number; high: number } | null {
	if (offers.length === 0) return null;
	const prices = offers.map((o) => o.PricePerSecond * SECONDS_AN_HOUR);
	const round = (n: number) => Math.round(n * 1_000_000) / 1_000_000;
	return { low: round(Math.min(...prices)), high: round(Math.max(...prices)) };
}

export function showRange(range: { low: number; high: number }, currency: string): string {
	return range.low === range.high ? `${currency} ${range.low} an hour` : `${currency} ${range.low}–${range.high} an hour`;
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function problems(offers: SetOffer[], filters: SetFilter[]): string[] {
	const found: string[] = [];
	const ids = [...offers.map((o) => o.Id), ...filters.map((f) => f.Id)];
	for (const id of new Set(ids)) if (ids.filter((i) => i === id).length > 1) found.push(`'${id}' names more than one offer or filter`);
	const claimed = new Map<string, { name: string; ids: string[] }>();
	for (const o of offers)
		for (const name of o.DeviceNames) {
			const key = name.trim().toLowerCase();
			const held = claimed.get(key) ?? { name: name.trim(), ids: [] };
			if (!held.ids.includes(o.Id)) held.ids.push(o.Id);
			claimed.set(key, held);
		}
	for (const { name, ids: by } of claimed.values()) if (by.length > 1) found.push(`device '${name}' is named by offers ${by.join(', ')}`);
	for (const f of filters) if (accepts(f, offers).length === 0) found.push(`filter '${f.Id}' accepts no offer`);
	return found;
}

export interface MenuCheck {
	offers: Parsed<SetOffer | null>[];
	filters: Parsed<SetFilter | null>[];
	complete: boolean;
	problems: string[];
	data: SetOffersData | null;
}

export function checkMenu(drafts: MenuDrafts, base: MenuDrafts): MenuCheck {
	const offers = drafts.offers.map(parseOffer);
	const filters = drafts.filters.map(parseFilter);
	const parsedOffers = offers.flatMap((o) => (o.value ? [o.value] : []));
	const parsedFilters = filters.flatMap((f) => (f.value ? [f.value] : []));
	const complete = parsedOffers.length === offers.length && parsedFilters.length === filters.length;
	const found = complete ? problems(parsedOffers, parsedFilters) : [];
	if (drafts.offers.length === 0) found.unshift('the menu holds at least one offer');
	if (drafts.offers.length > LIST_MOST || drafts.filters.length > LIST_MOST) found.unshift(`the menu holds at most ${LIST_MOST} offers and ${LIST_MOST} filters`);
	const sendOffers = offersChanged(drafts, base);
	const sendFilters = filtersChanged(drafts, base);
	const data = complete && found.length === 0 && (sendOffers || sendFilters) ? { ...(sendOffers ? { Offers: parsedOffers } : {}), ...(sendFilters ? { Filters: parsedFilters } : {}) } : null;
	return { offers, filters, complete, problems: found, data };
}

export function acceptedBy(filter: SetFilter | null, drafts: MenuDrafts): SetOffer[] | null {
	if (!filter) return null;
	return accepts(filter, drafts.offers.flatMap((d) => parseOffer(d).value ?? []));
}

export function cleanDeviceName(text: string | null | undefined): string {
	const trimmed = (text ?? '').trim();
	return trimmed.length <= DEVICE_NAME_MOST ? trimmed : '';
}

export function namedBy(drafts: MenuDrafts, name: string): OfferDraft | undefined {
	return drafts.offers.find((o) => o.deviceNames.some((n) => sameName(n, name)));
}

export function withDeviceName(drafts: MenuDrafts, offerKey: string, name: string): MenuDrafts {
	const clean = cleanDeviceName(name);
	const offer = drafts.offers.find((o) => o.key === offerKey);
	if (!clean || !offer || offer.deviceNames.some((n) => sameName(n, clean))) return drafts;
	return {
		...drafts,
		offers: drafts.offers.map((o) => (o.key === offerKey && !o.deviceNames.some((n) => sameName(n, clean)) ? { ...o, deviceNames: [...o.deviceNames, clean] } : o))
	};
}

export function withoutDeviceName(drafts: MenuDrafts, offerKey: string, name: string): MenuDrafts {
	return { ...drafts, offers: drafts.offers.map((o) => (o.key === offerKey ? { ...o, deviceNames: o.deviceNames.filter((n) => n !== name) } : o)) };
}

export interface UnsoldRow {
	name: string;
	cards: number | null;
}

export function unsoldRows(unsold: UnsoldDevice[], drafts: MenuDrafts, asked: string): UnsoldRow[] {
	const rows: UnsoldRow[] = unsold.filter((u) => !namedBy(drafts, u.device_name)).map((u) => ({ name: u.device_name, cards: u.cards }));
	const wanted = cleanDeviceName(asked);
	if (wanted && !namedBy(drafts, wanted) && !rows.some((r) => sameName(r.name, wanted))) rows.unshift({ name: wanted, cards: null });
	return rows;
}

export function setAtText(at: string | null, formatAt: (iso: string) => string): string {
	return at ? `Set by an administrator, ${formatAt(at)}.` : "As the platform's menu file holds them: no administrator has set them.";
}

export interface MenuEdit {
	drafts: MenuDrafts;
	begun: MenuDrafts;
	edited: boolean;
	stale: boolean;
	error: string;
}

export function reconcile(state: MenuEdit, read: MenuDrafts): MenuEdit {
	if (!state.edited || (!offersChanged(state.drafts, read) && !filtersChanged(state.drafts, read)))
		return { drafts: read, begun: read, edited: false, stale: false, error: '' };
	return { ...state, stale: offersChanged(read, state.begun) || filtersChanged(read, state.begun) };
}

export function scrollFor(asked: string, loaded: boolean, scrolled: string): { to: string; scrolled: string } {
	if (!asked) return { to: '', scrolled: '' };
	if (!loaded || asked === scrolled) return { to: '', scrolled };
	return { to: asked, scrolled: asked };
}

export interface DroppedOffer {
	offer: string;
	filter: string;
}

export interface SaveOutcome {
	error: string;
	reread: boolean;
	recheckSession: boolean;
	dropped: DroppedOffer[];
}

const DROPPED_MOST = 64 * 64;

export function droppedOf(value: unknown): DroppedOffer[] {
	if (!Array.isArray(value)) return [];
	return value
		.slice(0, DROPPED_MOST)
		.filter((d): d is DroppedOffer => !!d && typeof d === 'object' && typeof (d as DroppedOffer).offer === 'string' && typeof (d as DroppedOffer).filter === 'string')
		.map((d) => ({ offer: d.offer, filter: d.filter }));
}

export function droppedText(dropped: DroppedOffer[]): string {
	if (dropped.length === 0) return '';
	const pairs = dropped.map((d) => `${d.offer} from ${d.filter}`).join('; ');
	return `Saved, and no longer in a filter it was in: ${pairs}. An order of that filter no longer takes those cards: lower the filter's floors or raise the offer's if that was not meant.`;
}

export function outcomeOfSave(status: number, body: { error?: string; unconfirmed?: boolean; dropped?: unknown } | null): SaveOutcome {
	if (status >= 200 && status < 300) return { error: '', reread: true, recheckSession: false, dropped: droppedOf(body?.dropped) };
	if (status === 401) return { error: 'Sign in again to change the menu.', reread: false, recheckSession: true, dropped: [] };
	if (body?.unconfirmed) return { error: body.error ?? 'The menu was sent and is not showing yet.', reread: true, recheckSession: false, dropped: [] };
	return { error: body?.error || 'The menu could not be changed. Try again in a moment.', reread: false, recheckSession: false, dropped: [] };
}
