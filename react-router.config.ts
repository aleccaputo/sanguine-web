import type { Config } from '@react-router/dev/config';

export default {
  ssr: true,
  // Fly terminates TLS and forwards plain HTTP, and react-router-serve does not trust
  // proxy headers, so request.url is http:// while the browser sends an https://
  // Origin. React Router 7 compares the whole origin (Remix v2 compared only the
  // host), so without this every form action in production fails with 400.
  allowedActionOrigins: [
    'sanguine-osrs.com',
    'www.sanguine-osrs.com',
    'sanguine-web.fly.dev',
  ],
} satisfies Config;
