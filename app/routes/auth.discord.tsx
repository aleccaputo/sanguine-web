import { type ActionFunctionArgs, redirect } from 'react-router';
import { beginDiscordLogin } from '~/services/auth.server';

export const loader = () => redirect('/login');

export const action = ({ request }: ActionFunctionArgs) =>
  beginDiscordLogin(request);
