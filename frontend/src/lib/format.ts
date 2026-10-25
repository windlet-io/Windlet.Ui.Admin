import { browser } from '$app/env';

export const FALLBACK_LOCALE = 'en-GB';

export function formatLocale(): string {
	return (browser && navigator.language) || FALLBACK_LOCALE;
}

const moneyFormats = new Map<string, Intl.NumberFormat>();

function moneyFormat(locale: string, currency: string, minDigits: number, maxDigits: number): Intl.NumberFormat {
	const key = `${locale}:${currency}:${minDigits}:${maxDigits}`;
	let f = moneyFormats.get(key);
	if (!f) {
		f = new Intl.NumberFormat(locale, {
			style: 'currency',
			currency,
			minimumFractionDigits: minDigits,
			maximumFractionDigits: maxDigits
		});
		moneyFormats.set(key, f);
	}
	return f;
}

export function formatMoney(amount: number, currency: string, locale = formatLocale()): string {
	const small = amount !== 0 && Math.abs(amount) < 0.1;
	return moneyFormat(locale, currency, 2, small ? 4 : 2).format(amount);
}

export function formatPrice(amount: number, currency: string, locale = formatLocale()): string {
	return moneyFormat(locale, currency, 2, 6).format(amount);
}

export function formatPercent(ratio: number, locale = formatLocale()): string {
	return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(ratio);
}

export function formatNumber(n: number, maxDigits = 1, locale = formatLocale()): string {
	return new Intl.NumberFormat(locale, { maximumFractionDigits: maxDigits }).format(n);
}

export function formatDuration(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	const d = Math.floor(s / 86400);
	const h = Math.floor((s % 86400) / 3600);
	const m = Math.floor((s % 3600) / 60);
	const sec = s % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	if (d > 0) return `${d}d ${h}h`;
	if (h > 0) return `${h}h ${pad(m)}m`;
	if (m > 0) return `${m}m ${pad(sec)}s`;
	return `${sec}s`;
}

export function formatHours(seconds: number, locale = formatLocale()): string {
	return `${formatNumber(seconds / 3600, 1, locale)} h`;
}

export function formatBytes(bytes: number, locale = formatLocale()): string {
	const gib = bytes / 1024 ** 3;
	if (gib >= 1) return `${formatNumber(gib, gib >= 10 ? 0 : 1, locale)} GiB`;
	if (bytes >= 1024 ** 2) return `${formatNumber(bytes / 1024 ** 2, 0, locale)} MiB`;
	if (bytes >= 1024) return `${formatNumber(bytes / 1024, 0, locale)} KiB`;
	return bytes > 0 ? `${formatNumber(bytes, 0, locale)} B` : '0';
}

export function formatTime(iso: string | null, locale = formatLocale()): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatClock(iso: string | null, locale = formatLocale(), timeZone?: string): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone }).format(new Date(iso));
}

export function formatDate(iso: string | null, locale = formatLocale()): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function formatCompute(c: { api: string; version?: string }, floor = false): string {
	const api = c.api === 'cuda' ? 'CUDA' : c.api === 'rocm' ? 'ROCm' : c.api === 'cpu' ? 'CPU' : c.api;
	return c.version ? `${api} ${c.version}${floor ? '+' : ''}` : api;
}

export function shortId(id: string, length = 6): string {
	return id.length > length ? id.slice(0, length) : id;
}
