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

const FORMAT_CHARS = /[\p{Cf}\p{Cc}]/gu;

export function cleanLabel(value: string): string {
	return value.replace(FORMAT_CHARS, '').trim();
}
