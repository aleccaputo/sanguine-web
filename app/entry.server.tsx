import * as Sentry from '@sentry/react-router';
import { PassThrough } from 'node:stream';

import { type EntryContext, ServerRouter } from 'react-router';
import { createReadableStreamFromReadable } from '@react-router/node';
import { isbot } from 'isbot';
import { renderToPipeableStream } from 'react-dom/server';
import { logger } from '~/utils/logger.server';

Sentry.init({
  dsn: 'https://7b77768a22c4791c07fe29ef65571a77@o4507144866627584.ingest.us.sentry.io/4507144866889728',
  tracesSampleRate: 1,
});

export const handleError = Sentry.createSentryHandleError({
  logErrors: false,
});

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
