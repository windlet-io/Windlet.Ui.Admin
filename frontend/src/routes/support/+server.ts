import type { RequestHandler } from './$types';
import { readInbox } from '#lib/server/support.js';

export const GET: RequestHandler = (event) => readInbox(event);
