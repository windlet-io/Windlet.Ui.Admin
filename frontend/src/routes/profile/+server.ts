import type { RequestHandler } from './$types';
import { readProfile } from '#lib/server/profile.js';

export const GET: RequestHandler = (event) => readProfile(event);
