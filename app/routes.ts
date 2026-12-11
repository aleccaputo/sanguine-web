import type { RouteConfig } from '@react-router/dev/routes';
import { flatRoutes } from '@react-router/fs-routes';

// Keep Remix's flat file-based convention: every file under app/routes is a route.
export default flatRoutes() satisfies RouteConfig;
