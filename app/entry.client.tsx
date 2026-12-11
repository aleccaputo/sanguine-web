import * as Sentry from '@sentry/react-router';
import { startTransition, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { HydratedRouter } from 'react-router/dom';

Sentry.init({
  enabled: window.location.hostname !== 'localhost',
  dsn: 'https://7b77768a22c4791c07fe29ef65571a77@o4507144866627584.ingest.us.sentry.io/4507144866889728',
  tracesSampleRate: 1,
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1,

  integrations: [
    // eslint-disable-next-line import/namespace
    Sentry.reactRouterTracingIntegration(),
    // eslint-disable-next-line import/namespace
    Sentry.replayIntegration(),
  ],
});

startTransition(() => {
  hydrateRoot(
    document,
    <StrictMode>
      <HydratedRouter />
    </StrictMode>,
  );
});
