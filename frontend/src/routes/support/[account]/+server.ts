import type { RequestHandler } from './$types';
import { readThread, submitReply } from '#lib/server/support.js';

export const GET: RequestHandler = (event) => readThread(event, event.params.account);

export const POST: RequestHandler = (event) => submitReply(event, event.params.account);
