import { describe, expect, it } from 'vitest';
import type { PlatformSetting } from './apiTypes';
import { GIB, inputOf, outcomeOfSet, parseInput, provenance, showValue } from './settingsView';

const quota: PlatformSetting = {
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

describe('a platform setting on the page', () => {
	it('shows bytes in GiB and edits them in GiB', () => {
		expect(showValue(quota, quota.value)).toBe('50 GiB');
		expect(inputOf(quota)).toBe('50');
		expect(inputOf({ ...quota, value: 1.5 * GIB })).toBe('1.5');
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

	it("rereads after a set the API took, or one it sent and could not confirm, and shows a refusal's words", () => {
		expect(outcomeOfSet(201, null)).toEqual({ error: '', reread: true, recheckSession: false });
		expect(outcomeOfSet(503, { error: 'Not showing yet.', unconfirmed: true })).toEqual({ error: 'Not showing yet.', reread: true, recheckSession: false });
		expect(outcomeOfSet(400, { error: 'Value must be between 1 GiB and 10 TiB.' })).toEqual({ error: 'Value must be between 1 GiB and 10 TiB.', reread: false, recheckSession: false });
		expect(outcomeOfSet(401, null).recheckSession).toBe(true);
		expect(outcomeOfSet(502, null).error).toBe('The setting could not be changed. Try again in a moment.');
	});
});
