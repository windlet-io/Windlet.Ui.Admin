export class OwnFetchError extends Error {
	constructor(
		public readonly status: number,
		message: string
	) {
		super(message);
		this.name = 'OwnFetchError';
	}
}

export async function fetchOwn<T>(path: string): Promise<T> {
	const res = await fetch(path, { cache: 'no-store', credentials: 'include', headers: { Accept: 'application/json' } });
	if (!res.ok) {
		const body = (await res.json().catch(() => null)) as { error?: string } | null;
		throw new OwnFetchError(res.status, body?.error ?? `HTTP ${res.status}`);
	}
	return (await res.json()) as T;
}

export async function postOwn<T>(path: string, body: unknown): Promise<T> {
	const res = await fetch(path, {
		method: 'POST',
		cache: 'no-store',
		credentials: 'include',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify(body)
	});
	if (!res.ok) {
		const refused = (await res.json().catch(() => null)) as { error?: string } | null;
		throw new OwnFetchError(res.status, refused?.error ?? `HTTP ${res.status}`);
	}
	return (await res.json()) as T;
}
