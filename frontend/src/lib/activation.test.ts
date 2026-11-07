import { describe, expect, it } from 'vitest';
import { activationHref, agentName, decidedBy, formatUserCode, isRegistrationId, normaliseUserCode, sameAgent, signInDestination } from './activation';

describe('normaliseUserCode', () => {
	it('accepts the code however the admin typed it', () => {
		expect(normaliseUserCode('xkcd-7946')).toBe('XKCD7946');
		expect(normaliseUserCode(' XKCD 7946 ')).toBe('XKCD7946');
		expect(normaliseUserCode('XKCD–7946')).toBe('XKCD7946');
	});

	it('refuses anything that is not eight symbols of the alphabet', () => {
		for (const raw of ['XKCD-794', 'XKCD-79466', 'ABCD-EFGH', 'XKCD-7940', '', null, undefined]) expect(normaliseUserCode(raw)).toBe('');
	});
});

describe('formatUserCode and activationHref', () => {
	it('shows a code as XXXX-XXXX on the activate page', () => {
		expect(formatUserCode('XKCD7946')).toBe('XKCD-7946');
		expect(activationHref('XKCD7946')).toBe('/activate?code=XKCD-7946');
		expect(activationHref('')).toBe('/activate');
	});
});

describe('isRegistrationId', () => {
	it('takes a registration id and nothing else', () => {
		expect(isRegistrationId('00000000-0000-4000-8000-0000000000b1')).toBe(true);
		expect(isRegistrationId('not-an-id')).toBe(false);
		expect(isRegistrationId(7)).toBe(false);
	});
});

describe('agentName', () => {
	it("names the agent by its label, and says so when it gave none that shows", () => {
		expect(agentName('ops agent')).toBe('ops agent');
		expect(agentName('')).toBe('An agent that gave no name');
	});
});

describe('signInDestination', () => {
	it('returns to the activate page with its code, and to the fleet from anywhere else', () => {
		expect(signInDestination('/activate?code=XKCD-7946')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate')).toBe('/activate');
		expect(signInDestination('')).toBe('/fleet');
		expect(signInDestination('https://evil.example/activate')).toBe('/fleet');
		expect(signInDestination('//evil.example/activate')).toBe('/fleet');
		expect(signInDestination('/\\evil.example/activate')).toBe('/fleet');
	});

	it('returns to the code however it stood in the address, and to nothing else the address held', () => {
		expect(signInDestination('/activate?code=xkcd7946')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=xkcd-7946&utm=mail')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=XKCD-7946&next=//evil.example')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=nope')).toBe('/activate');
	});
});

describe('a registration told on the admin feed (spec#284)', () => {
	it('names the decision its status records, and none for a claim', () => {
		expect([decidedBy('approved'), decidedBy('denied'), decidedBy('claimed'), decidedBy('pending')]).toEqual(['approve', 'deny', null, null]);
	});

	it('matches the agent told to the one shown, as both are named', () => {
		expect(sameAgent('Claude Code', 'Claude Code')).toBe(true);
		expect(sameAgent('Claude Code', 'Cursor')).toBe(false);
	});
});
