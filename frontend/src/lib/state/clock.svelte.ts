class Clock {
	now = $state(Date.now());
}

export const clock = new Clock();

let timer: ReturnType<typeof setInterval> | null = null;

export function startClock(): void {
	if (timer || typeof window === 'undefined') return;
	clock.now = Date.now();
	timer = setInterval(() => {
		clock.now = Date.now();
	}, 1000);
}
