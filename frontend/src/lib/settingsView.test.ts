import { describe, expect, it } from 'vitest';
import type { PlatformSetting } from './apiTypes';
import { accountIdOf, groupsOf, labelIn, shownGroupOf, accountProvenance, ACCOUNT_END_WARNING, ACCOUNT_SET_WARNING, askedTitle, askedWarning, answered, freeTabId, awaitedFrom, boundsOf, categoriesOf, edited, GIB, inputOf, NO_EDITS, outcomeOfSet, parseInput, pendingValue, PLATFORMS, provenance, hasSizesScope, SIZES_SCOPE, SET_WARNING, settle, showValue, unitOf } from './settingsView';

const quota: PlatformSetting & { kind: 'number' } = {
	kind: 'number',
	currency: 'EUR',
	category: 'Storage',
	name: 'registry.quota_bytes',
	label: 'Registry quota per account',
	description: 'What each account may keep in the registry.',
	unit: 'bytes',
	value: 50 * GIB,
	default: 50 * GIB,
	minimum: GIB,
	maximum: 10 * 1024 * GIB,
	is_default: true,
	set_by_you: false,
	set_at: null
};

const model: PlatformSetting = {
	kind: 'text',
	list: false,
	category: 'Console',
	name: 'console.model',
	label: 'Console model',
	description: 'The model the Console runs on.',
	value: 'gpt-5.6-luna',
	default: 'gpt-5.6-luna',
	is_default: true,
	set_by_you: false,
	set_at: null
};

const topUp: PlatformSetting & { kind: 'number' } = { ...quota, category: 'Funding', name: 'funding.min_top_up', unit: 'millionths', value: 5_000_000, default: 5_000_000, minimum: 500_000, maximum: 999_999_990_000 };
const lifetime: PlatformSetting & { kind: 'number' } = { ...quota, name: 'storage.url_seconds', unit: 'seconds', value: 900, default: 900, minimum: 60, maximum: 86400 };
const link: PlatformSetting & { kind: 'number' } = { ...quota, name: 'size.large.download_bytes_per_second', unit: 'bytes per second', value: 15_000_000, default: 0, minimum: 0, maximum: 10_000_000_000 };

describe('the categories of the settings', () => {
	it('gives the sizes alone a note on which orders their disk and their node floors reach', () => {
		expect(SIZES_SCOPE).toContain('disk reaches only an order by size');
		expect(SIZES_SCOPE).toContain('node floors');
		expect(hasSizesScope('Sizes')).toBe(true);
		expect(hasSizesScope('Prices')).toBe(false);
		expect(hasSizesScope('Storage')).toBe(false);
	});

	it('are the ones the API serves, in its order, each with its settings', () => {
		expect(categoriesOf([quota, topUp, lifetime, model]).map((c) => [c.id, c.label, c.settings.map((s) => s.name)])).toEqual([
			['storage', 'Storage', ['registry.quota_bytes', 'storage.url_seconds']],
			['funding', 'Funding', ['funding.min_top_up']],
			['console', 'Console', ['console.model']]
		]);
		expect(categoriesOf([])).toEqual([]);
	});
});

describe('a category by size', () => {
	const sized = (name: string, label: string, category = 'Sizes') => ({ ...quota, category, name, label });
	const sizes = { id: 'sizes', label: 'Sizes', settings: [
		sized('size.small.disk_bytes', 'small: disk included'), sized('size.medium.disk_bytes', 'medium: disk included'),
		sized('size.small.image_room_bytes', 'small: image room a node needs'), sized('size.small.download_bytes_per_second', 'small: link speed a node needs'),
		sized('size.medium.image_room_bytes', 'medium: image room a node needs'), sized('size.medium.download_bytes_per_second', 'medium: link speed a node needs')
	] };

	it('shows the size the admin chose, and the first size when that one is no longer served', () => {
		const grouped = groupsOf(sizes);
		expect(shownGroupOf(grouped, undefined)).toBe('sizes-small');
		expect(shownGroupOf(grouped, 'sizes-medium')).toBe('sizes-medium');
		expect(shownGroupOf(grouped, 'sizes-xlarge')).toBe('sizes-small');
		expect(shownGroupOf({ loose: [], groups: [] }, 'sizes-small')).toBe('');
	});

	it("gathers each size's settings under it, in the order the API serves the sizes, so one size is managed in one place", () => {
		const { loose, groups } = groupsOf(sizes);
		expect(loose).toEqual([]);
		expect(groups.map((g) => [g.id, g.label, g.settings.map((s) => s.name)])).toEqual([
			['sizes-small', 'Small', ['size.small.disk_bytes', 'size.small.image_room_bytes', 'size.small.download_bytes_per_second']],
			['sizes-medium', 'Medium', ['size.medium.disk_bytes', 'size.medium.image_room_bytes', 'size.medium.download_bytes_per_second']]
		]);
		expect(groups[0]!.settings.map((s) => labelIn(s, groups[0]!))).toEqual(['Disk included', 'Image room a node needs', 'Link speed a node needs']);
	});

	it('keeps a setting of no size above the sizes, and names a price without its size', () => {
		const prices = { id: 'prices', label: 'Prices', settings: [
			sized('price.small.consumer.base', 'small, consumer: base', 'Prices'), sized('price.small.consumer.return', 'small, consumer: return', 'Prices'),
			sized('price.large.consumer.base', 'large, consumer: base', 'Prices'), sized('price.large.consumer.return', 'large, consumer: return', 'Prices'),
			sized('price.fleet_return_multiplier', "The fleet's return multiplier", 'Prices')
		] };
		const { loose, groups } = groupsOf(prices);
		expect(loose.map((s) => s.name)).toEqual(['price.fleet_return_multiplier']);
		expect(groups.map((g) => g.label)).toEqual(['Small', 'Large']);
		expect(labelIn(groups[1]!.settings[0]!, groups[1]!)).toBe('Consumer: base');
		expect(labelIn(loose[0]!, null)).toBe("The fleet's return multiplier");
	});

	it('leaves a category whose names hold no size as it is', () => {
		const storage = { id: 'storage', label: 'Storage', settings: [quota, lifetime, sized('storage.output_seconds', 'Output upload window', 'Storage')] };
		expect(groupsOf(storage)).toEqual({ loose: storage.settings, groups: [] });
		expect(groupsOf({ id: 'one', label: 'One', settings: [sized('size.small.disk_bytes', 'small: disk included'), sized('size.small.image_room_bytes', 'small: image room')] }).groups).toEqual([]);
	});
});

describe('a setting in another unit', () => {
	it('shows and edits an amount of money in its currency, sending millionths', () => {
		expect(showValue(topUp, topUp.value)).toBe('5.00 EUR');
		expect(inputOf(topUp)).toBe('5.00');
		expect(unitOf(topUp)).toBe('EUR');
		expect(boundsOf(topUp)).toBe('between 0.50 and 999999.99 EUR');
		expect(pendingValue(topUp, '5.00')).toBeNull();
		expect(pendingValue(topUp, '12.50')).toBe(12_500_000);
		expect(parseInput(topUp, 'lots').error).toBe('Enter a number of EUR.');
		expect(parseInput(topUp, '0.10').error).toBe('Enter between 0.50 and 999999.99 EUR.');
	});

	it('names its unit, and takes a whole number of it', () => {
		expect(showValue(lifetime, 900)).toBe('900 seconds');
		expect(unitOf(lifetime)).toBe('seconds');
		expect(boundsOf(lifetime)).toBe('between 60 and 86,400 seconds');
		expect(parseInput(lifetime, '1.5').error).toBe('Enter a whole number.');
		expect(parseInput(lifetime, '120')).toEqual({ value: 120, error: null });
	});

	it('shows and edits a link speed in MB a second, sending bytes a second', () => {
		expect(showValue(link, link.value)).toBe('15 MB/s');
		expect(inputOf(link)).toBe('15');
		expect(boundsOf(link)).toBe('between 0 and 10,000 MB/s');
		expect(parseInput(link, '2.4')).toEqual({ value: 2_400_000, error: null });
		expect(parseInput(link, 'fast').error).toBe('Enter a number of MB/s.');
		expect(showValue(link, 2_345_678)).toBe('2.345678 MB/s');
		expect(showValue(link, 1_000)).toBe('0.001 MB/s');
	});
});

describe('a category', () => {
	it('gives a tab an id that holds in the page and the address, whatever the API calls it', () => {
		const named = (category: string): PlatformSetting => ({ ...quota, category });
		expect(categoriesOf([named('Node limits'), named('Jobs'), named('jobs'), named('!!')]).map((c) => c.id)).toEqual(['node-limits', 'jobs', 'jobs-2', 'category']);
		expect(categoriesOf([named('x'), named('x-2'), named('X')]).map((c) => c.id)).toEqual(['x', 'x-2', 'x-3']);
	});
});

describe('an amount of money', () => {
	it('shows and edits what the API holds, to the millionth', () => {
		const exact = { ...topUp, value: 1_234_567 };
		expect(showValue(exact, exact.value)).toBe('1.234567 EUR');
		expect(inputOf(exact)).toBe('1.234567');
		expect(parseInput(exact, inputOf(exact))).toEqual({ value: 1_234_567, error: null });
		expect(showValue(topUp, 5_000_000)).toBe('5.00 EUR');
		expect(showValue(topUp, 1_250_000)).toBe('1.25 EUR');
		expect(showValue(topUp, 5_000)).toBe('0.005 EUR');
	});
});

describe('a setting that holds text', () => {
	it('names the limit when the text is too long, before anything is sent', () => {
		expect(parseInput(model, 'x'.repeat(4096)).error).toBeNull();
		expect(parseInput(model, 'x'.repeat(4097)).error).toBe('Enter at most 4096 characters.');
	});

	it('shows and edits the text as it is, with no unit', () => {
		expect(showValue(model, model.value)).toBe('gpt-5.6-luna');
		expect(inputOf(model)).toBe('gpt-5.6-luna');
		expect(unitOf(model)).toBe('');
	});

	it('has something to save once the field holds other text, trimmed, and nothing when it is empty or the same', () => {
		expect(pendingValue(model, undefined)).toBeNull();
		expect(pendingValue(model, ' gpt-5.6-luna ')).toBeNull();
		expect(pendingValue(model, '  ')).toBeNull();
		expect(pendingValue(model, ' gpt-next ')).toBe('gpt-next');
		expect(parseInput(model, '  ')).toEqual({ value: null, error: 'Enter a value.' });
	});

	it('settles an unconfirmed set once the text changes', () => {
		const sent = awaitedFrom(model);
		const waiting = answered({ ...NO_EDITS, drafts: { [model.name]: 'gpt-next' } }, model.name, { error: 'Not confirmed.', reread: true }, sent);
		expect(settle(waiting, [model])).toBe(waiting);
		expect(settle(waiting, [{ ...model, value: 'gpt-next' }]).drafts).toEqual({});
	});
});

describe('a platform setting on the page', () => {
	it('shows bytes in GiB and edits them in GiB', () => {
		expect(showValue(quota, quota.value)).toBe('50 GiB');
		expect(inputOf(quota)).toBe('50');
		expect(inputOf({ ...quota, value: 1.5 * GIB })).toBe('1.5');
	});

	it('shows a value off the whole GiB with its bytes, never rounded away', () => {
		expect(showValue(quota, 10 * 1024 * GIB)).toBe('10,240 GiB');
		expect(showValue(quota, GIB + 1)).toBe('1 GiB (1,073,741,825 bytes)');
	});

	it('has nothing to save until the field is edited to another value', () => {
		const odd = { ...quota, value: GIB + 1, is_default: false };
		expect(pendingValue(odd, undefined)).toBeNull();
		expect(pendingValue(odd, inputOf(odd))).toBe(GIB);
		expect(pendingValue(quota, '50')).toBeNull();
		expect(pendingValue(quota, '60')).toBe(60 * GIB);
		expect(pendingValue(quota, 'lots')).toBeNull();
	});

	describe('a draft and the answer to its set', () => {
		const name = quota.name;
		const typed = edited(NO_EDITS, name, '60');
		const unconfirmed = answered(typed, name, { error: 'Not showing yet.', reread: true }, awaitedFrom(quota));

		it('keeps the draft and the error of a refusal, and waits for nothing', () => {
			expect(answered(typed, name, { error: 'Value must be between.', reread: false }, awaitedFrom(quota))).toEqual({
				drafts: { [name]: '60' },
				errors: { [name]: 'Value must be between.' },
				awaited: {}
			});
		});

		it('drops the draft and the error once a set is taken', () => {
			expect(answered(unconfirmed, name, { error: '', reread: true }, awaitedFrom(quota))).toEqual(NO_EDITS);
		});

		it('settles a set it could not confirm once the setting changes, whoever changed it, and not before', () => {
			expect(settle(unconfirmed, [quota])).toBe(unconfirmed);
			expect(settle(unconfirmed, [{ ...quota, value: 60 * GIB, set_at: '2026-10-28T10:00:00Z' }])).toEqual(NO_EDITS);
			expect(settle(unconfirmed, [{ ...quota, value: 70 * GIB, set_at: '2026-10-28T10:01:00Z' }])).toEqual(NO_EDITS);
		});

		it('lets an edit after an unconfirmed set stand when the setting then changes', () => {
			const retyped = edited(unconfirmed, name, '70');
			expect(retyped.errors).toEqual({});
			expect(settle(retyped, [{ ...quota, value: 60 * GIB, set_at: '2026-10-28T10:00:00Z' }]).drafts).toEqual({ [name]: '70' });
		});
	});

	it('reads what is typed as GiB, whole bytes, within the bounds', () => {
		expect(parseInput(quota, ' 100 ')).toEqual({ value: 100 * GIB, error: null });
		expect(parseInput(quota, '1.5')).toEqual({ value: 1.5 * GIB, error: null });
		expect(parseInput(quota, '0.5').error).toBe('Enter between 1 GiB and 10,240 GiB.');
		expect(parseInput(quota, '10241').error).toBe('Enter between 1 GiB and 10,240 GiB.');
		expect(parseInput(quota, '-1').error).toBe('Enter a number of GiB.');
		expect(parseInput(quota, 'lots').error).toBe('Enter a number of GiB.');
		expect(parseInput(quota, '').error).toBe('Enter a number of GiB.');
	});

	it('says whether the value is the default or who set it and when', () => {
		const at = () => '28 Oct, 10:00';
		expect(provenance(quota, at)).toBe('The default: no administrator has set it.');
		expect(provenance({ ...quota, is_default: false, set_at: '2026-10-28T10:00:00Z', set_by_you: true }, at)).toBe('Set by you, 28 Oct, 10:00.');
		expect(provenance({ ...quota, is_default: false, set_at: '2026-10-28T10:00:00Z' }, at)).toBe('Set by another administrator, 28 Oct, 10:00.');
	});

	it('takes an account id as the server does, trimmed, with no spaces and at most 64 characters', () => {
		expect(accountIdOf('  acct-1 ')).toBe('acct-1');
		expect(accountIdOf('two words')).toBeNull();
		expect(accountIdOf('a'.repeat(65))).toBeNull();
		expect(accountIdOf('a'.repeat(64))).toBe('a'.repeat(64));
	});

	it("gives the One account tab an id no category's tab holds", () => {
		expect(freeTabId('one-account', ['storage', 'jobs'])).toBe('one-account');
		expect(freeTabId('one-account', ['one-account', 'one-account-2'])).toBe('one-account-3');
	});

	it("lets an account holding the platform's value be given that same value as its own, and nothing else unchanged", () => {
		const platforms = { ...quota, value: 50 * GIB, is_default: true };
		expect(pendingValue(platforms, '50')).toBeNull();
		expect(pendingValue(platforms, '50', true)).toBe(50 * GIB);
		expect(pendingValue(platforms, undefined, true)).toBeNull();
		expect(pendingValue({ ...platforms, is_default: false }, '50', true)).toBeNull();
	});

	it("asks for a platform value, an account its own and the platform's again in words of its own, each with its warning", () => {
		expect(askedTitle({ setting: quota, value: 100 * GIB, account: null })).toBe('Set registry quota per account to 100 GiB?');
		expect(askedTitle({ setting: quota, value: 120 * GIB, account: 'acct-1' })).toBe('Set registry quota per account to 120 GiB for acct-1?');
		expect(askedTitle({ setting: quota, value: PLATFORMS, account: 'acct-1' })).toBe("Give acct-1 the platform's registry quota per account again?");
		expect([askedWarning({ value: 1, account: null }), askedWarning({ value: 1, account: 'acct-1' }), askedWarning({ value: PLATFORMS, account: 'acct-1' })]).toEqual([
			SET_WARNING,
			ACCOUNT_SET_WARNING,
			ACCOUNT_END_WARNING
		]);
	});

	it("says whether an account holds the platform's value or its own, and who gave it (spec#148)", () => {
		const at = () => '28 Oct, 10:00';
		expect(accountProvenance({ ...quota, is_default: true, set_at: null }, at)).toBe("The platform's value: no administrator gave this account its own.");
		expect(accountProvenance({ ...quota, is_default: false, set_at: '2026-10-28T10:00:00Z', set_by_you: true }, at)).toBe('Its own, given by you, 28 Oct, 10:00.');
		expect(accountProvenance({ ...quota, is_default: false, set_at: '2026-10-28T10:00:00Z' }, at)).toBe('Its own, given by another administrator, 28 Oct, 10:00.');
	});

	it("rereads after a set the API took, or one it sent and could not confirm, and shows a refusal's words", () => {
		expect(outcomeOfSet(201, null)).toEqual({ error: '', reread: true, recheckSession: false });
		expect(outcomeOfSet(503, { error: 'Not showing yet.', unconfirmed: true })).toEqual({ error: 'Not showing yet.', reread: true, recheckSession: false });
		expect(outcomeOfSet(400, { error: 'Value must be between 1 GiB and 10 TiB.' })).toEqual({ error: 'Value must be between 1 GiB and 10 TiB.', reread: false, recheckSession: false });
		expect(outcomeOfSet(401, null).recheckSession).toBe(true);
		expect(outcomeOfSet(502, null).error).toBe('The setting could not be changed. Try again in a moment.');
	});
});
