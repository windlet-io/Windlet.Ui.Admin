import { describe, expect, it } from 'vitest';
import { FALLBACK_LOCALE, formatBytes, formatCompute, formatDuration, formatLocale, formatMoney, formatNumber, formatPercent, formatPrice, formatClock } from './format';

const GB = 'en-GB';

describe('locale', () => {
	it('falls back to en-GB outside the browser', () => {
		expect(FALLBACK_LOCALE).toBe('en-GB');
		expect(formatLocale()).toBe(FALLBACK_LOCALE);
		expect(formatMoney(12.5, 'GBP')).toBe(formatMoney(12.5, 'GBP', GB));
	});

	it('follows the locale it is given while each figure keeps its own currency', () => {
		expect(formatMoney(12.5, 'GBP', 'de-DE')).toBe('12,50 £');
		expect(formatMoney(1234.5, 'USD', 'en-US')).toBe('$1,234.50');
		expect(formatMoney(1234.5, 'EUR', 'en-US')).toBe('€1,234.50');
		expect(formatNumber(1234.56, 1, 'de-DE')).toBe('1.234,6');
	});
});

describe('currency formatting', () => {
	it('carries the currency on every figure', () => {
		expect(formatMoney(12.5, 'GBP', GB)).toBe('£12.50');
		expect(formatMoney(3, 'EUR', GB)).toBe('€3.00');
		expect(formatMoney(1234.567, 'USD', GB)).toBe('US$1,234.57');
		expect(formatMoney(0.00076, 'GBP', GB)).toBe('£0.0008');
		expect(formatMoney(0, 'GBP', GB)).toBe('£0.00');
	});

	it('keeps the digits a price per second needs', () => {
		expect(formatPrice(0.00019, 'GBP', GB)).toBe('£0.00019');
		expect(formatPrice(0.684, 'GBP', GB)).toBe('£0.684');
		expect(formatPrice(2, 'GBP', GB)).toBe('£2.00');
	});
});

describe('other figures', () => {
	it('formats durations, sizes, shares and compute', () => {
		expect(formatDuration(45)).toBe('45s');
		expect(formatDuration(125)).toBe('2m 05s');
		expect(formatDuration(3 * 3600 + 7 * 60)).toBe('3h 07m');
		expect(formatDuration(2 * 86400 + 5 * 3600)).toBe('2d 5h');
		expect(formatBytes(32 * 1024 ** 3, GB)).toBe('32 GiB');
		expect(formatBytes(512 * 1024 ** 2, GB)).toBe('512 MiB');
		expect(formatBytes(4096, GB)).toBe('4 KiB');
		expect(formatBytes(300, GB)).toBe('300 B');
		expect(formatBytes(0, GB)).toBe('0');
		expect(formatPercent(0.4567, GB)).toBe('45.7%');
		expect(formatCompute({ api: 'cuda', version: '12.8' }, true)).toBe('CUDA 12.8+');
		expect(formatCompute({ api: 'cuda', version: '13.0' })).toBe('CUDA 13.0');
	});

	it('tells a reading or a log line by its second, in UTC on the server', () => {
		expect(formatClock('2026-10-25T14:02:17.5Z', GB, 'UTC')).toBe('14:02:17');
		expect(formatClock(null, GB)).toBe('—');
	});
});
