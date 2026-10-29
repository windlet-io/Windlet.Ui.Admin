import { browser } from '$app/env';

export const FALLBACK_LOCALE = 'en-GB';

export function formatLocale(): string {
	return (browser && navigator.language) || FALLBACK_LOCALE;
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

export function formatBytes(bytes: number, locale = formatLocale()): string {
	const gib = bytes / 1024 ** 3;
	if (gib >= 1) return `${formatNumber(gib, gib >= 10 ? 0 : 1, locale)} GiB`;
	if (bytes >= 1024 ** 2) return `${formatNumber(bytes / 1024 ** 2, 0, locale)} MiB`;
	if (bytes >= 1024) return `${formatNumber(bytes / 1024, 0, locale)} KiB`;
	return bytes > 0 ? `${formatNumber(bytes, 0, locale)} B` : '0';
}

/** A download rate, in megabytes a second as a speed test reads them. */
export function formatRate(bytesPerSecond: number, locale = formatLocale()): string {
	const mb = bytesPerSecond / 1e6;
	return `${formatNumber(mb, mb >= 100 ? 0 : 1, locale)} MB/s`;
}

/** A network interface's nominal speed, given in megabits a second. */
export function formatLinkSpeed(mbps: number, locale = formatLocale()): string {
	return mbps >= 1000 ? `${formatNumber(mbps / 1000, 1, locale)} Gbit/s` : `${formatNumber(mbps, 0, locale)} Mbit/s`;
}

export function formatTime(iso: string | null, locale = formatLocale()): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function formatDate(iso: string | null, locale = formatLocale()): string {
	if (!iso) return '—';
	return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}

export function formatCompute(c: { api: string; version?: string }, floor = false): string {
	const api = c.api === 'cuda' ? 'CUDA' : c.api === 'rocm' ? 'ROCm' : c.api === 'cpu' ? 'CPU' : c.api;
	return c.version ? `${api} ${c.version}${floor ? '+' : ''}` : api;
}

export function shortId(id: string, keep = 8): string {
	const prefix = /^(GPU|MIG)-/.exec(id)?.[0] ?? '';
	const rest = id.slice(prefix.length);
	return rest.length > 16 ? `${prefix}${rest.slice(0, keep)}…` : id;
}

export function shortBuild(build: string): string {
	return build.slice(0, 7);
}

export function imageParts(image: string): string[] {
	return image.split(/(?<=\/)/);
}
