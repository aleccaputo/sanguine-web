import { json } from '@remix-run/node';
import { EventsApiError } from '~/services/events-admin-service.server';
import { getUsersWithNicknames } from '~/services/sanguine-service.server';
import { getMemberNameMap } from '~/services/member-names.server';
import {
  mentionedMemberIds,
  nameMemberMentions,
} from '~/utils/event-admin-forms';
import type { IPickerMember } from '~/components/MemberPicker';

// Server-side pieces every event admin screen (tile race, bingo) shares.

/**
 * The clan roster feeding the member typeahead — same source the rest of the
 * site uses for nickname resolution.
 */
export const getRoster = async (): Promise<IPickerMember[]> => {
  const users = await getUsersWithNicknames();
  return users
    .flatMap(user =>
      user.nickname
        ? [{ discordId: user.discordId, nickname: user.nickname }]
        : [],
    )
    .sort((a, b) => a.nickname.localeCompare(b.nickname));
};

// "Already on another team: <@123> (Reapers)" reads as a name in Discord; here the
// id is looked up so staff see who it is.
const withMemberNames = async (message: string): Promise<string> => {
  const ids = mentionedMemberIds(message);
  if (ids.length === 0) {
    return message;
  }
  const names = await getMemberNameMap(ids).catch(
    (): Record<string, string> => ({}),
  );
  return nameMemberMentions(message, names);
};

/**
 * Turns a failed events API call into the inline `{ intent, errors }` payload
 * the admin forms render. API rejections keep their status and message;
 * fetch-level failures (timeout, connection refused) never produce a Response,
 * so they surface as a 503 instead of crashing to the error boundary. Anything
 * else is a real bug and is rethrown.
 */
export const eventsApiFailure = async (e: unknown, intent: string) => {
  if (e instanceof EventsApiError) {
    return json(
      { intent, errors: [await withMemberNames(e.message)] },
      { status: e.status },
    );
  }
  if (
    e instanceof TypeError ||
    (e instanceof Error &&
      (e.name === 'TimeoutError' || e.name === 'AbortError'))
  ) {
    return json(
      {
        intent,
        errors: ['The events API is unreachable. Try again shortly.'],
      },
      { status: 503 },
    );
  }
  throw e;
};
