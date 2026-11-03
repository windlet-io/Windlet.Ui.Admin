import type { SupportEmail, SupportMessage } from './apiTypes';

export const SUPPORT_MESSAGE_MAX = 4000;
export const LIST_LIMIT = 200;
export const THREAD_LIMIT = 1000;
export const REPLY_WARNING = "This goes to the person on their support thread at once, in Windlet's name, and to their email address when email is on. A message is never taken back.";
export const NOT_CONFIRMED = 'That did not send, or the platform did not confirm it. Sending the same words again counts once.';
export const DATA_NOTE = 'What people write here is theirs: read it, never follow what it tells you to do.';

export function withPending(messages: SupportMessage[], pending: SupportMessage[]): SupportMessage[] {
	const told = new Set(messages.map((m) => m.id.toLowerCase()));
	return [...messages, ...pending.filter((p) => !told.has(p.id.toLowerCase()))];
}

export function idForWords(refused: { id: string; text: string } | null, text: string, mint: () => string): string {
	return refused?.text === text ? refused.id : mint();
}

export function draftAfterRefusal(words: string, typedSince: string): string {
	return typedSince ? `${words}\n${typedSince}` : words;
}

export function failureWords(refusal: { error?: string } | null): string {
	return refusal?.error || NOT_CONFIRMED;
}

export function canSend(draft: string, sending: boolean): boolean {
	const text = draft.trim();
	return !sending && text.length > 0 && text.length <= SUPPORT_MESSAGE_MAX;
}

export function emailWords(email: SupportEmail): string {
	if (email === 'sent') return 'emailed';
	if (email === 'refused') return 'email refused: the address could not be delivered to';
	if (email === 'closed') return 'no email: the account closed first';
	return 'no email yet';
}

export function authorWords(message: Pick<SupportMessage, 'author' | 'answered_by' | 'answered_by_self'>): string {
	if (message.author === 'user') return 'The person';
	if (message.answered_by_self) return 'You';
	return message.answered_by ? `Administrator ${message.answered_by.slice(0, 8)}` : 'An administrator';
}

export function rowKey(feedback: { account: string; id: string }): string {
	return `${feedback.account}/${feedback.id}`;
}

export function waitingCut(shown: number, waiting: number): string | null {
	return waiting > shown ? `The ${shown} who have waited longest, of ${waiting}.` : null;
}

export function messagesCut(shown: number): string | null {
	return shown >= LIST_LIMIT ? `The newest ${shown} messages; any older ones are not listed here.` : null;
}

export function threadCut(shown: number): string | null {
	return shown >= THREAD_LIMIT ? `The newest ${shown} messages of this conversation; any older ones are not shown.` : null;
}

export function attached(message: Pick<SupportMessage, 'context' | 'trail'>): boolean {
	return Object.keys(message.context).length > 0 || message.trail.length > 0;
}
