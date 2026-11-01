import type { RequestHandler } from './$types';
import { readLogs } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readLogs(event);
