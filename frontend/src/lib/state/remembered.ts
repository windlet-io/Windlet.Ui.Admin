import { pageSizeOf } from '#lib/paging.js';

export const CHOICE_PREFIX = 'windlet-choice:';

function readText(key: string): string | null {
	try {
		return localStorage.getItem(CHOICE_PREFIX + key);
	} catch {
		return null;
	}
}

function writeChoice(key: string, value: string): void {
	try {
		localStorage.setItem(CHOICE_PREFIX + key, value);
	} catch {
		return;
	}
}

export function readPageSize(list: string): number {
	return pageSizeOf(readText(`page-size:${list}`));
}

export function writePageSize(list: string, size: number): void {
	writeChoice(`page-size:${list}`, String(size));
}
