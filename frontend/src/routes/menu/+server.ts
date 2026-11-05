import type { RequestHandler } from './$types';
import { readMenu, setMenu } from '#lib/server/menu.js';

export const GET: RequestHandler = (event) => readMenu(event);

export const POST: RequestHandler = (event) => setMenu(event);
