import { describe, expect, it } from 'vitest';
import { mentionedMemberIds, nameMemberMentions } from './event-admin-forms';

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
