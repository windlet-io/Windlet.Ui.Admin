class AuthDrawerState {
	open = $state(false);
}

export const authDrawer = new AuthDrawerState();

export function openAuthDrawer(): void {
	authDrawer.open = true;
}

export function closeAuthDrawer(): void {
	authDrawer.open = false;
}
