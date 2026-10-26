import type { RequestHandler } from './$types';
import { decideRegistration, readRegistration } from '#lib/server/activation.js';

export const GET: RequestHandler = (event) => readRegistration(event);

export const POST: RequestHandler = (event) => decideRegistration(event);
