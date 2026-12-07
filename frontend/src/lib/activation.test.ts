import { describe, expect, it } from 'vitest';
import { activationHref, agentName, decidedBy, formatUserCode, isRegistrationId, normaliseUserCode, onTold, sameAgent, signInDestination, takenWhenGone } from './activation';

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
	it('returns to the activate page with its code, and to the visitors from anywhere else', () => {
		expect(signInDestination('/activate?code=XKCD-7946')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate')).toBe('/activate');
		expect(signInDestination('')).toBe('/visitors');
		expect(signInDestination('https://evil.example/activate')).toBe('/visitors');
		expect(signInDestination('//evil.example/activate')).toBe('/visitors');
		expect(signInDestination('/\\evil.example/activate')).toBe('/visitors');
	});

	it('returns to the code however it stood in the address, and to nothing else the address held', () => {
		expect(signInDestination('/activate?code=xkcd7946')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=xkcd-7946&utm=mail')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=XKCD-7946&next=//evil.example')).toBe('/activate?code=XKCD-7946');
		expect(signInDestination('/activate?code=nope')).toBe('/activate');
	});
});

describe('a registration told on the admin feed (Windlet.Ui#164)', () => {
	it('names the decision its status records, and none for a claim', () => {
		expect([decidedBy('approved'), decidedBy('denied'), decidedBy('claimed'), decidedBy('pending')]).toEqual(['approve', 'deny', 'approve', null]);
	});

	it('matches the agent told to the one shown, as both are named', () => {
		expect(sameAgent('Claude Code', 'Claude Code')).toBe(true);
		expect(sameAgent('Claude Code', 'Cursor')).toBe(false);
	});
});

describe('onTold', () => {
	const page = { decided: null, decidedAgent: '', shownAgent: 'Claude Code', sending: false };

	it('looks the shown code up again when its agent is told changed', () => {
		expect(onTold(page, { status: 'approved', agent: 'Claude Code' })).toBe('look');
		expect(onTold(page, { status: 'denied', agent: 'Cursor' })).toBe('none');
		expect(onTold({ ...page, shownAgent: null }, { status: 'approved', agent: 'Claude Code' })).toBe('none');
	});

	it('holds what it is told while its own decision is being sent', () => {
		expect(onTold({ ...page, sending: true }, { status: 'approved', agent: 'Claude Code' })).toBe('hold');
	});

	it('after its own approval says only when that agent collected its key', () => {
		const approved = { ...page, decided: 'approve' as const, decidedAgent: 'Claude Code' };
		expect(onTold(approved, { status: 'claimed', agent: 'Claude Code' })).toBe('claimed');
		expect(onTold(approved, { status: 'claimed', agent: 'Cursor' })).toBe('none');
		expect(onTold(approved, { status: 'approved', agent: 'Claude Code' })).toBe('none');
		expect(onTold({ ...approved, decided: 'deny' }, { status: 'claimed', agent: 'Claude Code' })).toBe('none');
	});
});

describe('takenWhenGone', () => {
	it('takes an unconfirmed decision as taken when the code is gone and the told status is that decision', () => {
		expect(takenWhenGone(true, 'approve', { status: 'approved', agent: 'a' })).toEqual({ decided: 'approve', claimed: false });
		expect(takenWhenGone(true, 'approve', { status: 'claimed', agent: 'a' })).toEqual({ decided: 'approve', claimed: true });
		expect(takenWhenGone(true, 'deny', { status: 'denied', agent: 'a' })).toEqual({ decided: 'deny', claimed: false });
	});

	it('says the code is gone otherwise', () => {
		expect(takenWhenGone(true, 'approve', { status: 'denied', agent: 'a' })).toBeNull();
		expect(takenWhenGone(false, 'approve', { status: 'approved', agent: 'a' })).toBeNull();
		expect(takenWhenGone(true, null, { status: 'approved', agent: 'a' })).toBeNull();
		expect(takenWhenGone(true, 'approve', null)).toBeNull();
	});
});
