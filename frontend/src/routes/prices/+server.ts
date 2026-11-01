import type { RequestHandler } from './$types';
import { readPrices, setPrice } from '#lib/server/prices.js';

export const GET: RequestHandler = (event) => readPrices(event);

export const POST: RequestHandler = (event) => setPrice(event);
