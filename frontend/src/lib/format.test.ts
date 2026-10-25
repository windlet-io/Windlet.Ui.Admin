import { describe, expect, it } from 'vitest';
import { FALLBACK_LOCALE, formatBytes, formatCompute, formatDate, formatDuration, formatLocale, formatNumber, formatTime } from './format';

const GB = 'en-GB';

describe('locale', () => {
	it('falls back to en-GB outside the browser', () => {
		expect(FALLBACK_LOCALE).toBe('en-GB');
		expect(formatLocale()).toBe(FALLBACK_LOCALE);
		expect(formatNumber(1234.56, 1)).toBe(formatNumber(1234.56, 1, GB));
	});

	it('follows the locale it is given', () => {
		expect(formatNumber(1234.56, 1, 'de-DE')).toBe('1.234,6');
	});
});

describe('figures', () => {
	it('formats durations, sizes and compute', () => {
		expect(formatDuration(45)).toBe('45s');
		expect(formatDuration(125)).toBe('2m 05s');
		expect(formatDuration(3 * 3600 + 7 * 60)).toBe('3h 07m');
		expect(formatDuration(2 * 86400 + 5 * 3600)).toBe('2d 5h');
		expect(formatBytes(32 * 1024 ** 3, GB)).toBe('32 GiB');
		expect(formatBytes(512 * 1024 ** 2, GB)).toBe('512 MiB');
		expect(formatBytes(4096, GB)).toBe('4 KiB');
		expect(formatBytes(300, GB)).toBe('300 B');
		expect(formatBytes(0, GB)).toBe('0');
		expect(formatCompute({ api: 'cuda', version: '12.8' }, true)).toBe('CUDA 12.8+');
		expect(formatCompute({ api: 'cuda', version: '13.0' })).toBe('CUDA 13.0');
	});

	it('shows a dash for a time or a date that is not there', () => {
		expect(formatTime(null)).toBe('—');
		expect(formatDate(null)).toBe('—');
		expect(formatDate('2026-10-25T14:02:17Z', GB)).toBe('25 Oct 2026');
	});
});
