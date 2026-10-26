import type { RequestEvent } from '@sveltejs/kit';
import type { AdminRegistration, CommandAccepted } from '#lib/apiTypes.js';
import { formatUserCode, isRegistrationId, normaliseUserCode } from '#lib/activation.js';
import { createCloudEvent } from '#lib/cloudEvent.js';
import { fetchRemoteApiWithAuth, FetchError } from './fetchTyped';
import { mockDecide, mockRegistration, NO_PENDING_REGISTRATION } from './mockData';
import { apiErrorText, refusalOf } from './proxy';
import { cleanLabel, sanitiseText, UnencodableInputError } from './sanitise';
import { sendCloudEventCommand } from './sendCloudEventCommand';
import { adminSurface } from './surface';
import { getApiOrigin, isMockMode, json } from './utils';

const REASON_MAX = 500;
const NOT_A_CODE = 'That is not a code: eight letters and digits, like XXXX-XXXX.';
const TOO_MANY = 'Too many wrong codes. Wait a few minutes, then try again.';
const UNCONFIRMED = "The decision was sent and is not confirmed yet: the agent's next poll will read it once it is. Do not send it again.";
const DECISION_TIMEOUT_MS = 30_000;

const DECISIONS = {
	approve: { type: 'ApproveAdminRegistration', dataschema: 'approve-admin-registration/1.0' },
	deny: { type: 'DenyAdminRegistration', dataschema: 'deny-admin-registration/1.0' }
} as const;

type Action = keyof typeof DECISIONS;

function refusalOfActivation(event: RequestEvent, err: unknown): Response {
	console.error(`[activation] ${event.url.pathname}: ${err instanceof Error ? err.message : String(err)}`);
	if (err instanceof FetchError && err.status === 404) return json({ error: apiErrorText(err) ?? NO_PENDING_REGISTRATION }, 404);
	if (err instanceof FetchError && err.status === 429) return json({ error: apiErrorText(err) ?? TOO_MANY }, 429);
	if (err instanceof FetchError && err.status === 503 && apiErrorText(err)) return json({ error: apiErrorText(err) }, 503);
	return refusalOf(err, event.cookies.get('hanko'));
}

function refusalOfDecision(event: RequestEvent, err: unknown): Response {
	if (err instanceof FetchError && (err.status === 503 || err.status === 504)) {
		console.error(`[activation] ${event.url.pathname}: ${err.message}`);
		return json({ error: (err.status === 503 && apiErrorText(err)) || UNCONFIRMED, unconfirmed: true }, 503);
	}
	return refusalOfActivation(event, err);
}

export async function readRegistration(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	const code = normaliseUserCode(event.url.searchParams.get('code'));
	if (!code) return json({ error: NOT_A_CODE }, 400);
	if (isMockMode()) {
		const registration = mockRegistration(code);
		return registration ? json(registration) : json({ error: NO_PENDING_REGISTRATION }, 404);
	}
	const origin = getApiOrigin();
	if (!origin) return json({ error: 'The Windlet API is not configured.' }, 503);
	try {
		const surface = await adminSurface(event.fetch, origin);
		const registration = await fetchRemoteApiWithAuth<AdminRegistration>(event, event.fetch, surface.query('get-admin-registration', { userCode: formatUserCode(code) }));
		return json({ ...registration, agentLabel: cleanLabel(registration.agentLabel) });
	} catch (err) {
		return refusalOfActivation(event, err);
	}
}

interface Decision {
	action: Action;
	registrationId: string;
	code: string;
	reason: string;
}

function decisionOf(body: unknown): Decision | string {
	if (!body || typeof body !== 'object' || Array.isArray(body)) return 'The request is not a decision.';
	const { action, registrationId, userCode, reason } = body as Record<string, unknown>;
	if (action !== 'approve' && action !== 'deny') return 'action is approve or deny.';
	if (!isRegistrationId(registrationId)) return 'registrationId is not a registration id.';
	const code = typeof userCode === 'string' ? normaliseUserCode(userCode) : '';
	if (!code) return NOT_A_CODE;
	if (reason !== undefined && reason !== null && typeof reason !== 'string') return 'reason is text.';
	try {
		return { action, registrationId, code, reason: action === 'deny' ? sanitiseText(reason, REASON_MAX) : '' };
	} catch (err) {
		if (err instanceof UnencodableInputError) return err.message;
		throw err;
	}
}

export async function decideRegistration(event: RequestEvent): Promise<Response> {
	if (!event.locals.isAuthenticated) return json({ error: 'Sign in to see this.' }, 401);
	let body: unknown;
	try {
		body = await event.request.json();
	} catch {
		return json({ error: 'The request is not a decision.' }, 400);
	}
	const decision = decisionOf(body);
	if (typeof decision === 'string') return json({ error: decision }, 400);
	const { action, registrationId, code, reason } = decision;
	if (isMockMode()) {
		const accepted = mockDecide(action, registrationId, code);
		return accepted ? json(accepted, 201) : json({ error: NO_PENDING_REGISTRATION }, 404);
	}
	if (!getApiOrigin()) return json({ error: 'The Windlet API is not configured.' }, 503);
	const payload: Record<string, unknown> = { CorrelationId: registrationId, UserCode: formatUserCode(code) };
	if (reason) payload.Reason = reason;
	try {
		const accepted = (await sendCloudEventCommand(event, createCloudEvent({ source: 'windlet-ui-admin', ...DECISIONS[action], payload }), DECISION_TIMEOUT_MS)) as Partial<CommandAccepted> | null;
		return json({ id: accepted?.id ?? null, correlationId: accepted?.correlationId ?? registrationId }, 201);
	} catch (err) {
		return refusalOfDecision(event, err);
	}
}
