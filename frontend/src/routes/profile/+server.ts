import type { RequestHandler } from './$types';
import { readProfile, revokeKey } from '#lib/server/profile.js';

export const GET: RequestHandler = (event) => readProfile(event);

export const POST: RequestHandler = (event) => revokeKey(event);
