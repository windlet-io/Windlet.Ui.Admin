class Connectivity {
	stream = $state(false);
	api = $state(false);
	degraded = $derived(this.stream || this.api);
}

export const connectivity = new Connectivity();

export function reportStreamLost(): void {
	connectivity.stream = true;
}

export function reportStreamRestored(): void {
	connectivity.stream = false;
}

const PROBE_INTERVAL_MS = 20_000;
let probeTimer: ReturnType<typeof setInterval> | null = null;

export function startConnectivityProbe(): void {
	if (probeTimer) return;
	const probe = async () => {
		try {
			const res = await fetch('/api/health', { cache: 'no-store' });
			const body = (await res.json().catch(() => null)) as { ok?: unknown } | null;
			connectivity.api = !(res.ok && body?.ok === true);
		} catch {
			connectivity.api = true;
		}
	};
	void probe();
	probeTimer = setInterval(() => void probe(), PROBE_INTERVAL_MS);
}
