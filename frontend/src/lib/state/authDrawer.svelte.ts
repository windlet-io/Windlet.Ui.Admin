class AuthDrawerState {
	open = $state(false);
	returnTo = $state('');
}

export const authDrawer = new AuthDrawerState();

export function openAuthDrawer(returnTo = ''): void {
	authDrawer.returnTo = returnTo;
	authDrawer.open = true;
}

export function closeAuthDrawer(): void {
	authDrawer.open = false;
}
