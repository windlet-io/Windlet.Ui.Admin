import type { RequestHandler } from './$types';
import { readFleet } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readFleet(event);
