import type { RequestHandler } from './$types';
import { proxyEventStream } from '#lib/server/stream.js';

export const GET: RequestHandler = (event) => proxyEventStream(event);
