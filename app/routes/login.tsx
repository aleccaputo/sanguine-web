import {
  data,
  Form,
  type LoaderFunctionArgs,
  type MetaFunction,
  redirect,
  useLoaderData,
} from 'react-router';

import { Container, Text } from '@radix-ui/themes';
import { Button } from '~/components/button';
import {
  consumeLoginError,
  getSessionUser,
  NOT_STAFF_MESSAGE,
} from '~/services/auth.server';
import { PageHeader } from '~/components/PageHeader';

export const meta: MetaFunction = () => [{ title: 'Login | Events Admin' }];

export async function loader({ request }: LoaderFunctionArgs) {
  const user = await getSessionUser(request);
  if (user?.isStaff) {
    throw redirect('/admin');
  }
  // A failed login flashes its reason into the session; surface it instead of
  // silently looping back to the sign-in button. Non-staff logins throw the
  // NOT_STAFF_MESSAGE sentinel (no session is minted for them), which renders as
  // the denied copy rather than a generic OAuth failure.
  const { authError: flashed, setCookie } = await consumeLoginError(request);
  const denied =
    new URL(request.url).searchParams.has('denied') ||
    flashed === NOT_STAFF_MESSAGE;
  const authError = flashed && flashed !== NOT_STAFF_MESSAGE ? flashed : null;
  return data(
    { denied, authError },
    setCookie ? { headers: { 'Set-Cookie': setCookie } } : undefined,
  );
}

export default function Login() {
  const { denied, authError } = useLoaderData<typeof loader>();

  return (
    <Container size="2" mt="3" pb="6" px="4">
      <PageHeader title="Events admin" iconSrc="/sanguine_icon_small.png">
        Race configuration and overrides for event staff. Sign in with the
        Discord account that holds your staff role.
      </PageHeader>
      {denied && (
        <Text as="p" size="3" className="mb-4 text-red-400">
          That account doesn&apos;t hold an event staff role in the Sanguine
          server.
        </Text>
      )}
      {authError && (
        <Text as="p" size="3" className="mb-4 text-red-400">
          Discord sign-in failed: {authError}
        </Text>
      )}
      <Form method="post" action="/auth/discord">
        <Button variant="primary" size="md" type="submit">
          Sign in with Discord
        </Button>
      </Form>
    </Container>
  );
}
