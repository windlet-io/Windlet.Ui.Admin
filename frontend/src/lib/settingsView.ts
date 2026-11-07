import type { NumberSetting, PlatformSetting } from './apiTypes';
import { formatBytes, formatNumber } from './format';

export const GIB = 1024 ** 3;
const PER_MILLION = 1_000_000;
export const BYTES_PER_SECOND = 'bytes per second';
const MB = 1_000_000;
export const SETTING_TEXT_MAX = 4096;

export const SET_WARNING = 'The value holds from the moment it is set for every account but one that holds its own.';
export const PLATFORMS = 'default';
export const ACCOUNT_SET_WARNING = "This account keeps its own value whatever the platform's becomes, until it is given the platform's again.";
export const ACCOUNT_END_WARNING = "From now this account holds the platform's value, and moves with it.";

export type SettingValue = number | string;

export function unitOf(setting: PlatformSetting): string {
	if (setting.kind === 'text') return '';
	if (setting.unit === 'bytes') return 'GiB';
	if (setting.unit === BYTES_PER_SECOND) return 'MB/s';
	return setting.unit === 'millionths' ? setting.currency : setting.unit;
}

function figureOf(setting: NumberSetting, value: number): string {
	if (setting.unit === BYTES_PER_SECOND) return formatNumber(value / MB, 6);
	return setting.unit === 'millionths' ? (value / PER_MILLION).toFixed(6).replace(/0{1,4}$/, '') : formatNumber(value, 0);
}

export function showValue(setting: PlatformSetting, value: SettingValue): string {
	if (typeof value === 'string') return value;
	if (setting.kind === 'text') return formatNumber(value, 0);
	if (setting.unit !== 'bytes') return `${figureOf(setting, value)} ${unitOf(setting)}`;
	return value % GIB === 0 ? `${formatNumber(value / GIB, 0)} GiB` : `${formatBytes(value)} (${formatNumber(value, 0)} bytes)`;
}

export function boundsOf(setting: NumberSetting): string {
	const least = setting.unit === 'bytes' ? showValue(setting, setting.minimum) : figureOf(setting, setting.minimum);
	return `between ${least} and ${showValue(setting, setting.maximum)}`;
}

export function inputOf(setting: PlatformSetting): string {
	if (setting.kind === 'text') return setting.value;
	if (setting.unit === 'millionths') return figureOf(setting, setting.value);
	if (setting.unit === BYTES_PER_SECOND) return String(setting.value / MB);
	return setting.unit === 'bytes' ? String(Math.round((setting.value / GIB) * 100) / 100) : String(setting.value);
}

export type Parsed<V extends SettingValue = SettingValue> = { value: V; error: null } | { value: null; error: string };

export function parseInput(setting: PlatformSetting, text: string): Parsed {
	const trimmed = text.trim();
	if (setting.kind === 'text') {
		if (!trimmed) return { value: null, error: 'Enter a value.' };
		return trimmed.length <= SETTING_TEXT_MAX ? { value: trimmed, error: null } : { value: null, error: `Enter at most ${SETTING_TEXT_MAX} characters.` };
	}
	if (!/^\d+(\.\d+)?$/.test(trimmed)) return { value: null, error: `Enter a number of ${unitOf(setting)}.` };
	const scale = setting.unit === 'bytes' ? GIB : setting.unit === 'millionths' || setting.unit === BYTES_PER_SECOND ? PER_MILLION : 1;
	const value = scale === 1 ? Number(trimmed) : Math.round(Number(trimmed) * scale);
	if (!Number.isSafeInteger(value)) return { value: null, error: 'Enter a whole number.' };
	if (value < setting.minimum || value > setting.maximum)
		return { value: null, error: `Enter ${boundsOf(setting)}.` };
	return { value, error: null };
}

export function pendingValue(setting: PlatformSetting, draft: string | undefined, onAccount = false): SettingValue | null {
	if (draft === undefined) return null;
	const { value } = parseInput(setting, draft);
	if (value === null) return null;
	return value !== setting.value || (onAccount && setting.is_default) ? value : null;
}

export interface Asked {
	setting: PlatformSetting;
	value: SettingValue;
	account: string | null;
}

export function askedTitle(asked: Asked): string {
	const label = asked.setting.label.toLowerCase();
	if (!asked.account) return `Set ${label} to ${showValue(asked.setting, asked.value)}?`;
	return asked.value === PLATFORMS ? `Give ${asked.account} the platform's ${label} again?` : `Set ${label} to ${showValue(asked.setting, asked.value)} for ${asked.account}?`;
}

export function askedWarning(asked: Pick<Asked, 'value' | 'account'>): string {
	if (!asked.account) return SET_WARNING;
	return asked.value === PLATFORMS ? ACCOUNT_END_WARNING : ACCOUNT_SET_WARNING;
}

export interface SettingCategory {
	id: string;
	label: string;
	settings: PlatformSetting[];
}

export const SIZES_SCOPE =
	"A size's disk reaches only an order by size: an order of a GPU model or a filter gets the disk of its offer or filter, which the Menu page changes. A size's node floors, the image room and link a node needs, reach every order: one of a GPU model or a filter is held to those of the size its device memory makes it. A node under a floor is not offered at that size, and its host sees why on its node page.";

export function hasSizesScope(label: string): boolean {
	return label === 'Sizes';
}

export function categoriesOf(settings: PlatformSetting[]): SettingCategory[] {
	const categories = new Map<string, PlatformSetting[]>();
	for (const setting of settings) categories.set(setting.category, [...(categories.get(setting.category) ?? []), setting]);
	const ids = new Set<string>();
	return [...categories].map(([label, held]) => {
		const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
		let id = slug;
		for (let next = 2; ids.has(id); next++) id = `${slug}-${next}`;
		ids.add(id);
		return { id, label, settings: held };
	});
}

export interface SettingGroup {
	id: string;
	label: string;
	settings: PlatformSetting[];
}

export interface GroupedSettings {
	/** The settings that belong to no one group, such as the fleet's return multiplier among the prices: shown above the groups. */
	loose: PlatformSetting[];
	/** One per size (or whatever a category's names hold second, as price.small.consumer.base does), in the order the API serves them. */
	groups: SettingGroup[];
}

/**
 * A category's settings by the part of their names that repeats, the size in size.small.disk_bytes and price.small.consumer.base,
 * so a size's settings are managed together rather than spread down the page. A category whose names hold no such part, or one
 * group alone, is not grouped.
 */
export function groupsOf(category: SettingCategory): GroupedSettings {
	const keyOf = (s: PlatformSetting) => {
		const parts = s.name.split('.');
		return parts.length >= 3 ? parts[1]! : null;
	};
	const held = new Map<string, PlatformSetting[]>();
	for (const setting of category.settings) {
		const key = keyOf(setting);
		if (key !== null) held.set(key, [...(held.get(key) ?? []), setting]);
	}
	if (held.size < 2 || [...held.values()].some((g) => g.length < 2)) return { loose: category.settings, groups: [] };
	return {
		loose: category.settings.filter((s) => keyOf(s) === null),
		groups: [...held].map(([key, settings]) => ({ id: `${category.id}-${key.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, label: capitalised(key), settings }))
	};
}

function capitalised(text: string): string {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A setting's label within its group, without the group's name its label starts with: "small: disk included" under Small is "Disk included". */
export function labelIn(setting: PlatformSetting, group: SettingGroup | null): string {
	if (!group) return setting.label;
	const name = group.label.toLowerCase();
	const lower = setting.label.toLowerCase();
	for (const joint of [': ', ', ']) if (lower.startsWith(name + joint)) return capitalised(setting.label.slice(name.length + joint.length));
	return setting.label;
}

export const ACCOUNT_ID_ERROR = 'Name an account by its id, as the admin feed and the fleet show it: no spaces, at most 64 characters.';

export function accountIdOf(text: string): string | null {
	const id = text.trim();
	return /^\S{1,64}$/.test(id) ? id : null;
}

export function freeTabId(wanted: string, taken: string[]): string {
	let id = wanted;
	for (let next = 2; taken.includes(id); next++) id = `${wanted}-${next}`;
	return id;
}

export interface Awaited {
	value: SettingValue;
	setAt: string | null;
}

export function awaitedFrom(setting: PlatformSetting): Awaited {
	return { value: setting.value, setAt: setting.set_at };
}

export function without<T>(record: Record<string, T>, names: string[]): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([name]) => !names.includes(name)));
}

export interface Edits {
	drafts: Record<string, string>;
	errors: Record<string, string>;
	awaited: Record<string, Awaited>;
}

export const NO_EDITS: Edits = { drafts: {}, errors: {}, awaited: {} };

export function edited(edits: Edits, name: string, text: string): Edits {
	return { drafts: { ...edits.drafts, [name]: text }, errors: without(edits.errors, [name]), awaited: without(edits.awaited, [name]) };
}

export function answered(edits: Edits, name: string, outcome: Pick<SetOutcome, 'error' | 'reread'>, sentFrom: Awaited): Edits {
	if (!outcome.error) return { drafts: without(edits.drafts, [name]), errors: without(edits.errors, [name]), awaited: without(edits.awaited, [name]) };
	return {
		drafts: edits.drafts,
		errors: { ...edits.errors, [name]: outcome.error },
		awaited: outcome.reread ? { ...edits.awaited, [name]: sentFrom } : without(edits.awaited, [name])
	};
}

export function settle(edits: Edits, settings: PlatformSetting[]): Edits {
	const done = settings
		.filter((s) => {
			const sent = edits.awaited[s.name];
			return sent !== undefined && (sent.value !== s.value || sent.setAt !== s.set_at);
		})
		.map((s) => s.name);
	if (done.length === 0) return edits;
	return { drafts: without(edits.drafts, done), errors: without(edits.errors, done), awaited: without(edits.awaited, done) };
}

export function accountProvenance(setting: PlatformSetting, formatAt: (iso: string | null) => string): string {
	if (setting.is_default || !setting.set_at) return "The platform's value: no administrator gave this account its own.";
	return `Its own, given by ${setting.set_by_you ? 'you' : 'another administrator'}, ${formatAt(setting.set_at)}.`;
}

export function provenance(setting: PlatformSetting, formatAt: (iso: string | null) => string): string {
	if (setting.is_default || !setting.set_at) return 'The default: no administrator has set it.';
	return `Set by ${setting.set_by_you ? 'you' : 'another administrator'}, ${formatAt(setting.set_at)}.`;
}

export interface SetOutcome {
	error: string;
	reread: boolean;
	recheckSession: boolean;
}

export function outcomeOfSet(status: number, body: { error?: string; unconfirmed?: boolean } | null): SetOutcome {
	if (status >= 200 && status < 300) return { error: '', reread: true, recheckSession: false };
	if (status === 401) return { error: 'Sign in again to change a setting.', reread: false, recheckSession: true };
	if (body?.unconfirmed) return { error: body.error ?? 'The change was sent and is not showing yet.', reread: true, recheckSession: false };
	return { error: body?.error || 'The setting could not be changed. Try again in a moment.', reread: false, recheckSession: false };
}
