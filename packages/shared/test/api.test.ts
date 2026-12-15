import { describe, expect, it } from 'vite-plus/test';
import {
  formatInviteCode,
  INVITE_ALPHABET,
  isHouseholdId,
  isUserId,
  parseInviteCode,
  parseJoinRequest,
  parseSignInRequest,
  type InviteCode,
} from '../src/index.ts';

describe('invite codes', () => {
  it('reads a code however it was typed and shows it as ABC-234', () => {
    for (const typed of ['ABC234', 'abc-234', ' Abc 234 ', 'ABC-\t234']) {
      const code = parseInviteCode(typed);
      expect(code).toBe('ABC234');
      expect(formatInviteCode(code!)).toBe('ABC-234');
    }
  });

  it('round-trips every code through its display form', () => {
    const code = INVITE_ALPHABET.slice(0, 6) as InviteCode;
    expect(parseInviteCode(formatInviteCode(code))).toBe(code);
  });

  it('refuses the wrong length and characters that look alike', () => {
    for (const typed of ['', 'ABC23', 'ABC2345', 'ABC-23O', 'ABC-230', 'ABC-23I', 'ABC-231', 'ABC-23L', 'ABC_234']) {
      expect(parseInviteCode(typed)).toBeUndefined();
    }
  });

  it('leaves the look-alikes out of the alphabet', () => {
    expect([...INVITE_ALPHABET].filter((char) => '0O1IL'.includes(char))).toEqual([]);
    expect(new Set(INVITE_ALPHABET).size).toBe(INVITE_ALPHABET.length);
  });
});

describe('request bodies', () => {
  it('parses a sign-in body and refuses anything else', () => {
    expect(parseSignInRequest({ idToken: 'a.b.c' })).toEqual({ idToken: 'a.b.c' });
    for (const body of [undefined, null, 'a.b.c', [], {}, { idToken: '' }, { idToken: 1 }]) {
      expect(parseSignInRequest(body)).toBeUndefined();
    }
  });

  it('parses a join body into a code', () => {
    expect(parseJoinRequest({ code: 'abc-234' })).toBe('ABC234');
    for (const body of [undefined, { code: 123456 }, { code: 'ABC-23O' }, { invite: 'ABC234' }]) {
      expect(parseJoinRequest(body)).toBeUndefined();
    }
  });
});

describe('ids', () => {
  it('knows a household id is a lowercase UUID', () => {
    const id = crypto.randomUUID();
    expect(isHouseholdId(id)).toBe(true);
    expect(isHouseholdId(id.toUpperCase())).toBe(false);
    expect(isHouseholdId('household')).toBe(false);
  });

  it('knows a user id names its provider', () => {
    expect(isUserId('google:1234')).toBe(true);
    expect(isUserId('apple:001.abc.123')).toBe(true);
    for (const id of ['1234', 'github:1234', 'google:', 'google:12 34', null]) expect(isUserId(id)).toBe(false);
  });
});
