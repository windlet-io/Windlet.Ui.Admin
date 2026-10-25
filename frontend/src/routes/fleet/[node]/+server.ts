import type { RequestHandler } from './$types';
import { readFleetNode } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readFleetNode(event);
