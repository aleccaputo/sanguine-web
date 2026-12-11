import * as Sentry from '@sentry/react-router';
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useRouteError,
  type LinksFunction,
  type MetaFunction,
} from 'react-router';
import { Theme } from '@radix-ui/themes';
import tailwindStyleSheetUrl from './tailwind.css?url';

import Navbar from '~/components/navbar';
// import { LoadingBar } from '~/components/loading-bar';
import { RouteSkeletonLoader } from '~/components/route-skeleton-loader';
import { pageMeta } from '~/utils/seo';

// LOADING INDICATOR OPTIONS:
// Option 1: LoadingBar - Fixed top bar + center spinner
// Option 2: SkeletonLoader - Generic full page skeleton
// Option 3: RouteSkeletonLoader - Route-specific skeletons (RECOMMENDED)
// To switch, uncomment the desired import above and component below

export const links: LinksFunction = () => [
  { rel: 'stylesheet', href: tailwindStyleSheetUrl },
  { rel: 'icon', href: '/favicon.ico' },
];

export const meta: MetaFunction = ({ location }) =>
  pageMeta({
    description:
      'Old School RuneScape PvM clan. Active community with raids, bossing, and weekly events.',
    pathname: location.pathname,
  });

export function Layout() {
  return (
    <html lang="en" style={{ height: '100%' }}>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body style={{ minHeight: '100%' }}>
        <Theme appearance={'dark'}>
          <Navbar />

          {/* Loading Indicator - Choose one: */}
          {/* <LoadingBar /> */}
          {/* <SkeletonLoader /> */}
          <RouteSkeletonLoader />

          <div className="px-4 pt-[73px] sm:px-6">
            <Outlet />
          </div>
          <ScrollRestoration />
          <Scripts />
        </Theme>
      </body>
    </html>
  );
}

export const ErrorBoundary = () => {
  const error = useRouteError();
  // Expected 4xx responses (thrown 404s and the like) are not errors worth reporting.
  if (!isRouteErrorResponse(error) || error.status >= 500) {
    Sentry.captureException(error);
  }
  return <div>Something went wrong</div>;
};

export default function App() {
  return <Outlet />;
}
