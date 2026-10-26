const CONTROL_CHARS = new RegExp('[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F-\\u009F\\uFEFF]', 'g');

export class UnencodableInputError extends Error {
	constructor() {
		super('Input contains characters that cannot be encoded.');
		this.name = 'UnencodableInputError';
	}
}

export function sanitiseText(value: unknown, maxLength: number): string {
	if (typeof value !== 'string') return '';
	if (!value.isWellFormed()) throw new UnencodableInputError();
	const cleaned = value.normalize('NFC').replace(CONTROL_CHARS, '').trim();
	if (cleaned.length <= maxLength) return cleaned;
	const cut = cleaned.slice(0, maxLength);
	return cut.isWellFormed() ? cut : cut.slice(0, -1);
}

const HIDDEN_CHARS = /(?![‌‍])[\p{Cf}\p{Cc}ᅟᅠ⠀ㅤﾠ]/gu;
const SPACES = /\p{Zs}+/gu;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

export function cleanLabel(value: string): string {
	const cleaned = value.replace(HIDDEN_CHARS, '').replace(SPACES, ' ').trim();
	return VISIBLE.test(cleaned) ? cleaned : '';
}
