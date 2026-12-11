import * as process from 'process';
import { createCookieSessionStorage, redirect } from 'react-router';
import { Authenticator } from 'remix-auth';
import { OAuth2Strategy } from 'remix-auth-oauth2';
import { getGuildMember } from '~/services/discord-admin-service.server';
import { audit } from '~/services/audit.server';

/**
 * Discord OAuth for the admin portal. Anyone can complete Discord's side of the
 * dance (OAuth providers don't know about guild roles), but the verify callback
 * refuses to mint a session for non-staff — the staff-role check (the same roles
 * the events bot honors) throws NOT_STAFF_MESSAGE, the callback flashes it and
 * bounces to /login, and no session is ever written. requireStaff still gates
 * every /admin loader and action as defense in depth.
 */
export interface ISessionUser {
  discordId: string;
  username: string;
  avatarUrl: string | null;
  isStaff: boolean;
  /**
   * Admin, moderator, or owner: the staff roles minus event team. Gates the screens that
   * show member-level data (clan insights). Stamped at login like isStaff, so a session
   * minted before the flag existed reads as false until the member logs in again.
   */
  isModerator: boolean;
}

/** The fields of Discord's GET /users/@me this module reads. */
interface IDiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
}

interface ISessionData {
  user: ISessionUser;
}

interface ISessionFlashData {
  authError: string;
}

const isProduction = process.env.NODE_ENV === 'production';

// Same posture as the events API's token check: refuse to boot in production rather
// than sign staff sessions with a publicly known constant anyone could forge.
const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret && isProduction) {
  throw new Error('SESSION_SECRET must be set in production');
}

export const sessionStorage = createCookieSessionStorage<
  ISessionData,
  ISessionFlashData
>({
  cookie: {
    name: '__sanguine_admin',
    httpOnly: true,
    path: '/',
    sameSite: 'lax',
    secrets: [sessionSecret ?? 'dev-only-insecure-secret'],
    secure: isProduction,
    // Also bounds how long a revoked staff role keeps portal access, since isStaff is
    // stamped into the session at login.
    maxAge: 60 * 60 * 24 * 7,
  },
});

// Moderator-level roles; unset vars are ignored.
const moderatorRoleIds = [
  process.env.ADMIN_ROLE_ID,
  process.env.MOD_ROLE_ID,
  process.env.OWNER_ROLE_ID,
].filter((id): id is string => !!id);

// Any of these roles counts as event staff: the moderator roles plus event team.
const staffRoleIds = [
  ...moderatorRoleIds,
  ...[process.env.EVENT_TEAM_ROLE_ID].filter((id): id is string => !!id),
];

// Sentinel carried through the login error flash so /login can tell "wrong role"
// apart from a genuinely failed OAuth exchange.
export const NOT_STAFF_MESSAGE = 'not-staff';

const DISCORD_STRATEGY = 'discord';

const fetchDiscordUser = async (accessToken: string): Promise<IDiscordUser> => {
  const response = await fetch('https://discord.com/api/users/@me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error(`Discord API returned ${response.status} fetching profile`);
  }
  return (await response.json()) as IDiscordUser;
};

const verifyDiscordUser = async (
  profile: IDiscordUser,
): Promise<ISessionUser> => {
  try {
    const member = await getGuildMember(profile.id);
    const isStaff =
      !!member && member.roles.some(role => staffRoleIds.includes(role));
    const isModerator =
      !!member && member.roles.some(role => moderatorRoleIds.includes(role));
    const username = member?.nick ?? profile.global_name ?? profile.username;
    audit('auth.login', {
      discordId: profile.id,
      username,
      isStaff,
      isModerator,
    });
    if (!isStaff) {
      throw new Error(NOT_STAFF_MESSAGE);
    }
    return {
      discordId: profile.id,
      username,
      avatarUrl: profile.avatar
        ? `https://cdn.discordapp.com/avatars/${profile.id}/${profile.avatar}.png?size=64`
        : null,
      isStaff,
      isModerator,
    };
  } catch (error) {
    // The denied path is already audited above as auth.login with isStaff:false.
    if (error instanceof Error && error.message === NOT_STAFF_MESSAGE) {
      throw error;
    }
    // The callback turns this into a flashed error on /login; make sure the real
    // cause also lands in the server log.
    audit('auth.login_failed', {
      discordId: profile.id,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

const authenticator = new Authenticator<ISessionUser>().use(
  new OAuth2Strategy<ISessionUser>(
    {
      // Holds the OAuth state and PKCE verifier between the redirect to Discord and
      // the callback; only the /auth routes ever need it.
      cookie: {
        name: '__sanguine_oauth',
        path: '/auth',
        httpOnly: true,
        sameSite: 'Lax',
        maxAge: 60 * 10,
        ...(isProduction ? { secure: true as const } : {}),
      },
      clientId: process.env.DISCORD_CLIENT_ID ?? '',
      clientSecret: process.env.DISCORD_CLIENT_SECRET ?? '',
      authorizationEndpoint: 'https://discord.com/oauth2/authorize',
      tokenEndpoint: 'https://discord.com/api/oauth2/token',
      redirectURI:
        process.env.DISCORD_CALLBACK_URL ??
        'http://localhost:5173/auth/discord/callback',
      scopes: ['identify'],
    },
    async ({ tokens }) =>
      verifyDiscordUser(await fetchDiscordUser(tokens.accessToken())),
  ),
  DISCORD_STRATEGY,
);

const getSession = (request: Request) =>
  sessionStorage.getSession(request.headers.get('Cookie'));

/** Starts the Discord dance: always throws the redirect to Discord's consent screen. */
export const beginDiscordLogin = async (request: Request): Promise<never> => {
  await authenticator.authenticate(DISCORD_STRATEGY, request);
  // authenticate only returns on the callback leg, which never reaches here.
  throw redirect('/login');
};

/**
 * Finishes the dance on the callback: staff get a session and land on /admin;
 * anyone else lands back on /login with the reason flashed (NOT_STAFF_MESSAGE for a
 * real account without a staff role).
 */
export const completeDiscordLogin = async (
  request: Request,
): Promise<Response> => {
  const session = await getSession(request);
  try {
    const user = await authenticator.authenticate(DISCORD_STRATEGY, request);
    session.set('user', user);
    return redirect('/admin', {
      headers: { 'Set-Cookie': await sessionStorage.commitSession(session) },
    });
  } catch (error) {
    if (error instanceof Response) {
      throw error;
    }
    session.flash(
      'authError',
      error instanceof Error ? error.message : 'Unknown error',
    );
    return redirect('/login', {
      headers: { 'Set-Cookie': await sessionStorage.commitSession(session) },
    });
  }
};

/**
 * The reason the last login attempt failed, if any, read once: the returned cookie
 * header clears the flash and must be sent with the response.
 */
export const consumeLoginError = async (
  request: Request,
): Promise<{ authError: string | null; setCookie: string }> => {
  const session = await getSession(request);
  const authError = session.get('authError') ?? null;
  return { authError, setCookie: await sessionStorage.commitSession(session) };
};

/** Clears the session and redirects. */
export const logout = async (
  request: Request,
  redirectTo: string,
): Promise<Response> =>
  redirect(redirectTo, {
    headers: {
      'Set-Cookie': await sessionStorage.destroySession(
        await getSession(request),
      ),
    },
  });

export const getSessionUser = async (
  request: Request,
): Promise<ISessionUser | null> =>
  (await getSession(request)).get('user') ?? null;

/**
 * The logged-in staff member, or a redirect to /login (with ?denied for non-staff).
 * Non-staff sessions are no longer minted at login, so the isStaff branch is
 * defense in depth: it covers sessions issued before that change and any future
 * regression in the verify callback.
 */
export const requireStaff = async (request: Request): Promise<ISessionUser> => {
  const user = await getSessionUser(request);
  if (!user) {
    throw redirect('/login');
  }
  if (!user.isStaff) {
    // A signed-in non-staff account reaching for /admin is worth an audit line;
    // anonymous visitors bounced to /login are just traffic.
    audit('auth.denied', {
      discordId: user.discordId,
      username: user.username,
      path: new URL(request.url).pathname,
    });
    throw redirect('/login?denied=1');
  }
  return user;
};

/**
 * The logged-in moderator/admin/owner, or a redirect: anonymous and non-staff go through
 * requireStaff's handling; event team lands back on /admin with a notice. Use on every
 * loader and action of a moderator-only screen, including its resource routes.
 */
export const requireModerator = async (
  request: Request,
): Promise<ISessionUser> => {
  const user = await requireStaff(request);
  if (typeof user.isModerator !== 'boolean') {
    // Minted before isModerator existed: not a denial, just a cookie that predates the flag.
    // Clear it and send them through login so the real roles get stamped.
    audit('auth.stale_session', {
      discordId: user.discordId,
      username: user.username,
      path: new URL(request.url).pathname,
    });
    throw await logout(request, '/login');
  }
  if (!user.isModerator) {
    audit('auth.denied', {
      discordId: user.discordId,
      username: user.username,
      path: new URL(request.url).pathname,
      reason: 'moderator-only',
    });
    throw redirect('/admin?denied=moderator');
  }
  return user;
};
