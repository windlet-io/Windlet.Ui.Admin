import type { RequestHandler } from './$types';
import { readSiteAnalytics } from '#lib/server/reads.js';

export const GET: RequestHandler = (event) => readSiteAnalytics(event);
