import type { PriceAmount } from './apiTypes';
import { type Parsed, without } from './settingsView';

const AMOUNT = /^price\.([a-z0-9]+)\.(datacenter|consumer)\.(base|return)$/;
const PER_MILLION = 1_000_000;
const HUNDREDTHS = 100;

export const NO_OVERRIDE = 'default';
export const FLEET_MULTIPLIER = 'price.fleet_return_multiplier';

export type Tier = 'datacenter' | 'consumer';

export interface TierAmounts {
	tier: Tier;
	base: PriceAmount;
	ret: PriceAmount;
}

export interface SizeAmounts {
	size: string;
	tiers: TierAmounts[];
}

export function isMultiplier(amount: Pick<PriceAmount, 'name'>): boolean {
	return !AMOUNT.test(amount.name);
}

export function bySize(amounts: PriceAmount[]): SizeAmounts[] {
	const sizes = new Map<string, Map<Tier, { base?: PriceAmount; ret?: PriceAmount }>>();
	for (const amount of amounts) {
		const match = AMOUNT.exec(amount.name);
		if (!match) continue;
		const [, size, tier, part] = match as unknown as [string, string, Tier, 'base' | 'return'];
		const tiers = sizes.get(size) ?? new Map<Tier, { base?: PriceAmount; ret?: PriceAmount }>();
		const held = tiers.get(tier) ?? {};
		tiers.set(tier, part === 'base' ? { ...held, base: amount } : { ...held, ret: amount });
		sizes.set(size, tiers);
	}
	return [...sizes].map(([size, tiers]) => ({
		size,
		tiers: [...tiers].flatMap(([tier, { base, ret }]) => (base && ret ? [{ tier, base, ret }] : []))
	}));
}

export function ofTier(amounts: PriceAmount[], tier: Tier): { size: string; row: TierAmounts }[] {
	return bySize(amounts).flatMap(({ size, tiers }) => {
		const row = tiers.find((t) => t.tier === tier);
		return row ? [{ size, row }] : [];
	});
}

export function multiplierOf(amounts: PriceAmount[]): PriceAmount | undefined {
	return amounts.find(isMultiplier);
}

export function pricePerHour(row: TierAmounts, multiplier: number): number {
	return row.base.value + (row.ret.value * multiplier) / HUNDREDTHS;
}

export function multiplierFor(tier: Tier, multiplier: number, account: string | null): number {
	return tier === 'consumer' && !account ? HUNDREDTHS : multiplier;
}

export function pendingOf(amount: PriceAmount, parsed: Parsed<number> | null, busy = false): number | null {
	if (busy) return null;
	const held = amount.global === null ? amount.value : amount.override;
	return parsed?.value !== undefined && parsed.value !== null && parsed.value !== held ? parsed.value : null;
}

export function consequence(name: string, account: string | null): string {
	if (account) return `This is kept for account ${account} and moves no price until orders are priced by the node they run on (spec#201).`;
	if (AMOUNT.exec(name)?.[2] === 'consumer') return 'This is kept and moves no price until an order can choose the consumer tier (spec#201).';
	return 'This holds for every order placed from the moment it is set.';
}

function money(millionths: number): string {
	return (millionths / PER_MILLION).toFixed(6).replace(/0{1,3}$/, '');
}

export function showAmount(amount: Pick<PriceAmount, 'name'>, value: number, currency: string): string {
	return isMultiplier(amount) ? (value / HUNDREDTHS).toFixed(2) : `${currency} ${money(value)} per hour`;
}

export function showPrice(millionths: number, currency: string): string {
	return `${currency} ${money(millionths)} per hour`;
}

export function inputOf(amount: PriceAmount): string {
	return isMultiplier(amount) ? (amount.value / HUNDREDTHS).toFixed(2) : money(amount.value);
}

export function parseAmount(amount: PriceAmount, text: string, currency: string): Parsed<number> {
	const trimmed = text.trim();
	if (!/^\d+(\.\d+)?$/.test(trimmed)) return { value: null, error: isMultiplier(amount) ? 'Enter a multiplier, such as 1.20.' : `Enter an amount of ${currency} per hour.` };
	const value = Math.round(Number(trimmed) * (isMultiplier(amount) ? HUNDREDTHS : PER_MILLION));
	if (!Number.isSafeInteger(value)) return { value: null, error: 'Enter a smaller number.' };
	if (value < amount.minimum || value > amount.maximum)
		return { value: null, error: `Enter between ${showAmount(amount, amount.minimum, currency)} and ${showAmount(amount, amount.maximum, currency)}.` };
	return { value, error: null };
}

export interface AwaitedAmount {
	value: number;
	setAt: string | null;
}

export function settleAmounts(errors: Record<string, string>, awaited: Record<string, AwaitedAmount>, held: Record<string, PriceAmount>): { errors: Record<string, string>; awaited: Record<string, AwaitedAmount> } {
	const done = Object.keys(awaited).filter((at) => {
		const now = held[at];
		const sent = awaited[at];
		return now !== undefined && sent !== undefined && (now.value !== sent.value || now.set_at !== sent.setAt);
	});
	if (done.length === 0) return { errors, awaited };
	return { errors: without(errors, done), awaited: without(awaited, done) };
}

export function provenance(amount: PriceAmount, formatAt: (iso: string | null) => string): string {
	if (!amount.set_at) return amount.global === null ? 'The default.' : 'No override.';
	return `Set by ${amount.set_by_you ? 'you' : 'another administrator'}, ${formatAt(amount.set_at)}.`;
}
