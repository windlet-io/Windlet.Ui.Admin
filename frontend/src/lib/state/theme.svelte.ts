export type Theme = 'dark' | 'light';

export const THEME_KEY = 'windlet-theme';

export function asTheme(value: string | null | undefined): Theme {
	return value === 'light' ? 'light' : 'dark';
}

class ThemeState {
	current = $state<Theme>('dark');
}

export const theme = new ThemeState();

export function initTheme(): void {
	theme.current = asTheme(document.documentElement.getAttribute('data-theme'));
}

export function setTheme(next: Theme): void {
	theme.current = next;
	document.documentElement.setAttribute('data-theme', next);
	try {
		localStorage.setItem(THEME_KEY, next);
	} catch {
		return;
	}
}

export function toggleTheme(): void {
	setTheme(theme.current === 'dark' ? 'light' : 'dark');
}
