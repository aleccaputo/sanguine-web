import { describe, expect, it } from 'vitest';
import {
  localDateTimeInputToIso,
  mentionedMemberIds,
  nameMemberMentions,
  CLEARED_DATE,
  parseEndDate,
  parsePlannedStart,
  revalidateAfterFailedActions,
  toLocalDateTimeInput,
} from './event-admin-forms';

const message =
  'A member can only be on one team. Already on another: <@111111111111111111> (Reapers), <@222222222222222222> (Wraiths), <@111111111111111111> (Shades).';

describe('mentionedMemberIds', () => {
  it('lists each mentioned id once', () => {
    expect(mentionedMemberIds(message)).toEqual([
      '111111111111111111',
      '222222222222222222',
    ]);
    expect(mentionedMemberIds('A team needs at least one member.')).toEqual([]);
  });
});

describe('nameMemberMentions', () => {
  it('swaps mentions for names and keeps the id when the name is unknown', () => {
    expect(
      nameMemberMentions(message, { '111111111111111111': 'MrPooter' }),
    ).toBe(
      'A member can only be on one team. Already on another: MrPooter (Reapers), member 222222222222222222 (Wraiths), MrPooter (Shades).',
    );
  });

  it('leaves a message with no mentions alone', () => {
    expect(nameMemberMentions('Add at least one team.', {})).toBe(
      'Add at least one team.',
    );
  });
});

describe('end date and time', () => {
  it('round-trips an instant through the datetime-local field, in any timezone', () => {
    const iso = '2026-12-13T04:59:00.000Z';
    const local = toLocalDateTimeInput(iso);

    expect(local).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
    expect(localDateTimeInputToIso(local)).toBe(iso);
  });

  it('reads the field as the local wall-clock time it shows', () => {
    const typed = '2026-12-12T23:59';

    expect(new Date(localDateTimeInputToIso(typed)).getHours()).toBe(23);
    expect(toLocalDateTimeInput(localDateTimeInputToIso(typed))).toBe(typed);
  });

  it('stores what staff typed in their own timezone as the matching UTC instant', () => {
    const original = process.env.TZ;
    try {
      // Saturday 11:59 PM in New York (UTC-5 in December) is 04:59 UTC on Sunday
      process.env.TZ = 'America/New_York';
      expect(localDateTimeInputToIso('2026-12-12T23:59')).toBe(
        '2026-12-13T04:59:00.000Z',
      );
      // The same stored instant shown to someone in London, then Sydney
      process.env.TZ = 'Europe/London';
      expect(toLocalDateTimeInput('2026-12-13T04:59:00.000Z')).toBe(
        '2026-12-13T04:59',
      );
      process.env.TZ = 'Australia/Sydney';
      expect(toLocalDateTimeInput('2026-12-13T04:59:00.000Z')).toBe(
        '2026-12-13T15:59',
      );
      // Summer time is the zone's business, not ours: July in New York is UTC-4
      process.env.TZ = 'America/New_York';
      expect(localDateTimeInputToIso('2026-07-04T18:00')).toBe(
        '2026-07-04T22:00:00.000Z',
      );
    } finally {
      // Assigning undefined would store the string "undefined"
      if (original === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = original;
      }
    }
  });

  it('treats an empty or half-typed field as no date', () => {
    expect(localDateTimeInputToIso('')).toBe('');
    expect(localDateTimeInputToIso('2026-12-')).toBe('');
    expect(toLocalDateTimeInput('not a date')).toBe('');
  });

  it('accepts only a posted end that is still ahead', () => {
    const now = Date.parse('2026-12-02T12:00:00.000Z');

    expect(parseEndDate('2026-12-13T04:59:00.000Z', now)).toBe(
      '2026-12-13T04:59:00.000Z',
    );
    expect(parseEndDate('2026-12-01T00:00:00.000Z', now)).toBeNull();
    expect(parseEndDate('saturday night', now)).toBeNull();
    expect(parseEndDate('', now)).toBeNull();
    expect(parseEndDate(null, now)).toBeNull();
  });
});

describe('parsePlannedStart', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');

  it('reads an untouched field as no change', () => {
    expect(parsePlannedStart('', now)).toEqual({ kind: 'unchanged' });
    expect(parsePlannedStart(null, now)).toEqual({ kind: 'unchanged' });
  });

  it('reads an emptied field as a request to clear the start', () => {
    expect(parsePlannedStart(CLEARED_DATE, now)).toEqual({ kind: 'clear' });
  });

  it('takes an instant that is still ahead, as UTC', () => {
    expect(parsePlannedStart('2026-12-04T18:00:00-05:00', now)).toEqual({
      kind: 'set',
      iso: '2026-12-04T23:00:00.000Z',
    });
  });

  it('rejects a start that has passed or is unreadable', () => {
    expect(parsePlannedStart('2026-12-03T11:59:00.000Z', now)).toEqual({
      kind: 'invalid',
    });
    expect(parsePlannedStart('friday at 6', now)).toEqual({ kind: 'invalid' });
  });
});

describe('revalidateAfterFailedActions', () => {
  const args = (
    actionStatus: number | undefined,
    defaultShouldRevalidate: boolean,
  ): Parameters<typeof revalidateAfterFailedActions>[0] => ({
    currentUrl: new URL('http://localhost/admin/tile-race'),
    currentParams: {},
    nextUrl: new URL('http://localhost/admin/tile-race'),
    nextParams: {},
    actionStatus,
    defaultShouldRevalidate,
  });

  it('reloads after a rejected action, which React Router 7 skips by default', () => {
    expect(revalidateAfterFailedActions(args(409, false))).toBe(true);
    expect(revalidateAfterFailedActions(args(400, false))).toBe(true);
    expect(revalidateAfterFailedActions(args(503, false))).toBe(true);
  });

  it('otherwise defers to the router', () => {
    expect(revalidateAfterFailedActions(args(200, true))).toBe(true);
    expect(revalidateAfterFailedActions(args(undefined, false))).toBe(false);
    expect(revalidateAfterFailedActions(args(undefined, true))).toBe(true);
  });
});
