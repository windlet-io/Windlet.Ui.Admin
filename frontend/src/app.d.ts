declare global {
	namespace App {
		interface Locals {
			userEmail: string;
			subject: string;
			isAuthenticated: boolean;
		}
	}
}

export {};
