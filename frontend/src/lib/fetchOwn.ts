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
