import {
  cleanNickname,
  getNicknameMapByDiscordIds,
} from '~/services/sanguine-service.server';
import { getGuildMemberNames } from '~/services/discord-admin-service.server';

// Each Discord lookup is its own request (cached per member afterwards), so one
// page view never fans out further than this.
const MAX_DISCORD_LOOKUPS = 25;

/**
 * Display names for Discord ids: the clan nickname where the clan database has
 * one, otherwise what the member is called in the Discord server. Ids that
 * resolve to neither are left out.
 */
export const getMemberNameMap = async (
  discordIds: string[],
): Promise<Record<string, string>> => {
  // Names are decoration: a clan database hiccup must not take the page down
  const nicknames = await getNicknameMapByDiscordIds(discordIds).catch(
    (): Record<string, string> => ({}),
  );
  const unnamed = discordIds
    .filter(id => !nicknames[id])
    .slice(0, MAX_DISCORD_LOOKUPS);
  const discordNames =
    unnamed.length > 0
      ? await getGuildMemberNames(unnamed).catch(
          (): Record<string, string> => ({}),
        )
      : {};
  return {
    ...Object.fromEntries(
      Object.entries(discordNames).map(([id, name]) => [
        id,
        cleanNickname(name),
      ]),
    ),
    ...nicknames,
  };
};
