import * as Sentry from '@sentry/react-router';
import { PassThrough } from 'node:stream';

import {
  type EntryContext,
  type HandleErrorFunction,
  isRouteErrorResponse,
  ServerRouter,
} from 'react-router';
import { createReadableStreamFromReadable } from '@react-router/node';
import { isbot } from 'isbot';
import { renderToPipeableStream } from 'react-dom/server';
import { logger } from '~/utils/logger.server';

Sentry.init({
  dsn: 'https://7b77768a22c4791c07fe29ef65571a77@o4507144866627584.ingest.us.sentry.io/4507144866889728',
  tracesSampleRate: 1,
});

const reportToSentry = Sentry.createSentryHandleError({
  logErrors: false,
});

// A URL with no matching route (scanner probes, hashed assets from a tab opened
// before a deploy) reaches here as the router's own 404, and a POST to a route
// with no action (bots posting to /) as its own 405. The visitor gets a normal
// error page; there is nothing to report.
export const handleError: HandleErrorFunction = (error, args) => {
  if (
    isRouteErrorResponse(error) &&
    (error.status === 404 || error.status === 405)
  )
    return;
  return reportToSentry(error, args);
};

// Deferred promises still pending after this long are rejected so the stream can
// close; the render is aborted a second later to flush those rejections.
export const streamTimeout = 10_000;

function handleRequest(
  request: Request,
  responseStatusCode: number,
  responseHeaders: Headers,
  routerContext: EntryContext,
) {
  // Bots get the whole document at once (onAllReady) so they never index a
  // fallback; browsers stream from the shell.
  const readyEvent = isbot(request.headers.get('user-agent') || '')
    ? 'onAllReady'
    : 'onShellReady';

  return new Promise<Response>((resolve, reject) => {
    let shellRendered = false;
    let statusCode = responseStatusCode;
    const { pipe, abort } = renderToPipeableStream(
      <ServerRouter context={routerContext} url={request.url} />,
      {
        [readyEvent]() {
          shellRendered = true;
          const body = new PassThrough();
          const stream = createReadableStreamFromReadable(body);

          responseHeaders.set('Content-Type', 'text/html');

          resolve(
            new Response(stream, {
              headers: responseHeaders,
              status: statusCode,
            }),
          );

          pipe(body);
        },
        onShellError(error: unknown) {
          reject(error);
        },
        onError(error: unknown) {
          statusCode = 500;
          // Log streaming rendering errors from inside the shell. Errors during
          // the initial shell render reject above and are logged by the router.
          if (shellRendered) {
            logger.error({ err: error }, 'streaming render error');
          }
        },
      },
    );

    setTimeout(abort, streamTimeout + 1000);
  });
}

export default Sentry.wrapSentryHandleRequest(handleRequest);
