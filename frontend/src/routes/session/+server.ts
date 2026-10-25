import type { RequestHandler } from './$types';
import { isMockMode, json } from '#lib/server/utils.js';

export const GET: RequestHandler = ({ locals }) => {
	const mockMode = isMockMode();
	if (!locals.isAuthenticated) return json({ isAuthenticated: false, mockMode });
	return json({ isAuthenticated: true, subject: locals.subject, userEmail: locals.userEmail, mockMode });
};
