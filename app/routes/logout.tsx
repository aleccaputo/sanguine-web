import { type ActionFunctionArgs, redirect } from 'react-router';
import { getSessionUser, logout } from '~/services/auth.server';
import { audit } from '~/services/audit.server';

export const loader = () => redirect('/');

export const action = async ({ request }: ActionFunctionArgs) => {
  const user = await getSessionUser(request);
  if (user) {
    audit('auth.logout', {
      discordId: user.discordId,
      username: user.username,
    });
  }
  return logout(request, '/');
};
