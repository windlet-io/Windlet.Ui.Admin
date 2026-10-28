import type { RequestHandler } from './$types';
import { readSettings, setSetting } from '#lib/server/settings.js';

export const GET: RequestHandler = (event) => readSettings(event);

export const POST: RequestHandler = (event) => setSetting(event);
