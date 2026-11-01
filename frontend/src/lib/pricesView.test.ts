import { describe, expect, it } from 'vitest';
import type { PriceAmount } from './apiTypes';
import { bySize, consequence, FLEET_MULTIPLIER, inputOf, multiplierFor, multiplierOf, ofTier, parseAmount, pendingOf, pricePerHour, provenance, settleAmounts, showAmount } from './pricesView';

function amount(name: string, value: number, more: Partial<PriceAmount> = {}): PriceAmount {
	return { name, label: name, description: '', value, minimum: 0, maximum: 1_000_000_000, global: null, override: null, set_by_you: false, set_at: null, ...more };
}

const BASE = amount('price.small.datacenter.base', 72_000);
const RET = amount('price.small.datacenter.return', 36_000);
const MULTIPLIER = amount(FLEET_MULTIPLIER, 120, { maximum: 300 });

describe('the prices page', () => {
	it('groups the amounts by size and tier and leaves the multiplier out of them', () => {
		const sizes = bySize([BASE, RET, MULTIPLIER, amount('price.small.consumer.base', 1), amount('price.small.consumer.return', 2)]);
		expect(sizes.map((s) => s.size)).toEqual(['small']);
		expect(sizes[0]?.tiers.map((t) => t.tier)).toEqual(['datacenter', 'consumer']);
		expect(sizes[0]?.tiers[0]?.base.value).toBe(72_000);
		expect(multiplierOf([BASE, MULTIPLIER])?.name).toBe(FLEET_MULTIPLIER);
	});

	it('gives one tab its tier, size by size in the order they came, and a size without that tier is left out', () => {
		const amounts = [BASE, RET, amount('price.large.datacenter.base', 3), amount('price.large.datacenter.return', 4), amount('price.large.consumer.base', 5), amount('price.large.consumer.return', 6), MULTIPLIER];
		expect(ofTier(amounts, 'datacenter').map((s) => [s.size, s.row.base.value])).toEqual([
			['small', 72_000],
			['large', 3]
		]);
		expect(ofTier(amounts, 'consumer').map((s) => s.size)).toEqual(['large']);
	});

	it('prices a tier at base plus return times the multiplier, so 0 still pays the base', () => {
		const row = { tier: 'datacenter' as const, base: BASE, ret: RET };
		expect(pricePerHour(row, 100)).toBe(108_000);
		expect(pricePerHour(row, 120)).toBeCloseTo(115_200);
		expect(pricePerHour(row, 0)).toBe(72_000);
	});

	it('prices a global consumer row at 1.00, since the fleet multiplier is not a host’s', () => {
		expect(multiplierFor('consumer', 120, null)).toBe(100);
		expect(multiplierFor('datacenter', 120, null)).toBe(120);
		expect(multiplierFor('consumer', 150, 'acct-1')).toBe(150);
	});

	it('offers a set only for a change, and an account may pin an override at the global amount', () => {
		expect(pendingOf(BASE, null)).toBeNull();
		expect(pendingOf(BASE, { value: 72_000, error: null })).toBeNull();
		expect(pendingOf(BASE, { value: 80_000, error: null })).toBe(80_000);
		expect(pendingOf(BASE, { value: null, error: 'no' })).toBeNull();
		expect(pendingOf({ ...BASE, global: 72_000 }, { value: 72_000, error: null })).toBe(72_000);
		expect(pendingOf({ ...BASE, global: 72_000, override: 80_000, value: 80_000 }, { value: 80_000, error: null })).toBeNull();
		expect(pendingOf(BASE, { value: 80_000, error: null }, true)).toBeNull();
	});

	it('says what setting it does: holds now for a datacenter amount, kept for a consumer amount or an account', () => {
		expect(consequence('price.small.datacenter.base', null)).toContain('every order');
		expect(consequence(FLEET_MULTIPLIER, null)).toContain('every order');
		expect(consequence('price.small.consumer.base', null)).toContain('moves no price');
		expect(consequence('price.small.datacenter.base', 'acct-1')).toContain('moves no price');
		expect(consequence('price.small.datacenter.base', 'acct-1')).toContain('acct-1');
	});

	it('shows and takes an amount in currency per hour and a multiplier as a decimal', () => {
		expect(showAmount(BASE, 144_000, 'EUR')).toBe('EUR 0.144 per hour');
		expect(showAmount(MULTIPLIER, 120, 'EUR')).toBe('1.20');
		expect(inputOf(BASE)).toBe('0.072');
		expect(inputOf(MULTIPLIER)).toBe('1.20');
		expect(parseAmount(BASE, '0.144', 'EUR')).toEqual({ value: 144_000, error: null });
		expect(parseAmount(MULTIPLIER, '1.2', 'EUR')).toEqual({ value: 120, error: null });
		expect(parseAmount(MULTIPLIER, '0', 'EUR')).toEqual({ value: 0, error: null });
	});

	it('refuses what is no number or outside the bounds, in words', () => {
		expect(parseAmount(BASE, 'abc', 'EUR').error).toContain('EUR per hour');
		expect(parseAmount(MULTIPLIER, '3.01', 'EUR').error).toContain('between 0.00 and 3.00');
	});

	it('keeps a set it could not confirm until its amount changes on a re-read, and then drops its error', () => {
		const at = BASE.name;
		const errors = { [at]: 'Not confirmed.', other: 'Kept.' };
		const awaited = { [at]: { value: BASE.value, setAt: BASE.set_at } };
		expect(settleAmounts(errors, awaited, { [at]: BASE })).toEqual({ errors, awaited });
		expect(settleAmounts(errors, awaited, {})).toEqual({ errors, awaited });
		expect(settleAmounts(errors, awaited, { [at]: { ...BASE, value: 80_000 } })).toEqual({ errors: { other: 'Kept.' }, awaited: {} });
		expect(settleAmounts(errors, awaited, { [at]: { ...BASE, set_at: '2026-11-01T10:00:00Z' } })).toEqual({ errors: { other: 'Kept.' }, awaited: {} });
	});

	it('says whose value it is', () => {
		const at = () => 'today';
		expect(provenance(BASE, at)).toBe('The default.');
		expect(provenance({ ...BASE, global: 1 }, at)).toBe('No override.');
		expect(provenance({ ...BASE, global: 1, override: 2, set_at: '2026-11-01T10:00:00Z', set_by_you: true }, at)).toBe('Set by you, today.');
	});
});
