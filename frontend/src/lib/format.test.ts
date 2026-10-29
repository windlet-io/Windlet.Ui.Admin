import { describe, expect, it } from 'vitest';
import { FALLBACK_LOCALE, formatBytes, formatCompute, formatDate, formatDuration, formatLinkSpeed, formatLocale, formatNumber, formatRate, formatTime, imageParts, shortBuild, shortId } from './format';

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

describe('long names', () => {
	it('shortens an id longer than 16 characters to its first eight, after a GPU or MIG prefix, and leaves a shorter one whole', () => {
		expect(shortId('13f2b729-e266-41a7-a421-7f82fad609c9')).toBe('13f2b729…');
		expect(shortId('GPU-461205f8-3c5c-6e9d-93c9-06512b890b38')).toBe('GPU-461205f8…');
		expect(shortId('MIG-9a1b2c3d-0000-4000-8000-000000000001')).toBe('MIG-9a1b2c3d…');
		expect(shortId('gpu-0')).toBe('gpu-0');
		expect(shortId('acct-host-01')).toBe('acct-host-01');
		expect(shortId('123456789')).toBe('123456789');
	});

	it('shows a build as its short sha', () => {
		expect(shortBuild('464378d0123456789abcdef0123456789abcdef0')).toBe('464378d');
	});

	it('splits an image after each slash, so it wraps between its parts and loses nothing', () => {
		const image = 'registry.windlet.io/a8a1eb85-5c30-49b4-a240-98856a5c56c6/registry-test:1';
		expect(imageParts(image)).toEqual(['registry.windlet.io/', 'a8a1eb85-5c30-49b4-a240-98856a5c56c6/', 'registry-test:1']);
		expect(imageParts(image).join('')).toBe(image);
		expect(imageParts('busybox')).toEqual(['busybox']);
	});
});

describe('formatRate and formatLinkSpeed', () => {
	it('reads a speed test in megabytes a second and a link in megabits or gigabits', () => {
		expect(formatRate(12_500_000, GB)).toBe('12.5 MB/s');
		expect(formatRate(422_000_000, GB)).toBe('422 MB/s');
		expect(formatLinkSpeed(100, GB)).toBe('100 Mbit/s');
		expect(formatLinkSpeed(1000, GB)).toBe('1 Gbit/s');
		expect(formatLinkSpeed(2500, GB)).toBe('2.5 Gbit/s');
	});
});
