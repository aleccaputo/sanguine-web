import type { LoaderFunctionArgs } from 'react-router';
import { completeDiscordLogin } from '~/services/auth.server';

export const loader = ({ request }: LoaderFunctionArgs) =>
  completeDiscordLogin(request);
