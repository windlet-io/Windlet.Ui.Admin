import { describe, expect, it } from 'vitest';
import { cleanLabel, sanitiseText, UnencodableInputError } from './sanitise';

describe('sanitiseText', () => {
	it('removes control characters and trims', () => {
		expect(sanitiseText('  not mine\u0007\u0000 ', 500)).toBe('not mine');
	});

	it('cuts text over the limit', () => {
		expect(sanitiseText('a'.repeat(510), 500)).toBe('a'.repeat(500));
	});

	it('never cuts a character in half at the limit', () => {
		const cut = sanitiseText(`${'a'.repeat(499)}😀`, 500);
		expect(cut).toBe('a'.repeat(499));
		expect(cut.isWellFormed()).toBe(true);
	});

	it('refuses text that cannot be encoded, and reads anything else as empty', () => {
		expect(() => sanitiseText('half \ud83d', 500)).toThrow(UnencodableInputError);
		expect(sanitiseText(7, 500)).toBe('');
	});
});

describe('cleanLabel', () => {
	it('drops what reorders or hides text, and the letters that render as nothing', () => {
		expect(cleanLabel('ops‮tnega‬ agent​⁦ here⁩﻿')).toBe('opstnega agent here');
		expect(cleanLabel('ㅤ⠀ᅟᅠﾠ')).toBe('');
		expect(cleanLabel('​​')).toBe('');
	});

	it('reads a label with nothing to see left in it as empty', () => {
		for (const label of ['‍', '‌‍', ' ‍ ', '͏', '឴', '️', '᠋']) expect(cleanLabel(label)).toBe('');
		expect(cleanLabel('ops ‍')).toBe('ops ‍');
	});

	it('folds runs of spaces of any kind into one', () => {
		expect(cleanLabel(' ops   agent　')).toBe('ops agent');
	});

	it('keeps the joiners that emoji sequences and scripts need', () => {
		expect(cleanLabel('👨‍👩‍👧 builder')).toBe('👨‍👩‍👧 builder');
		expect(cleanLabel('می‌خواهم')).toBe('می‌خواهم');
	});
});
