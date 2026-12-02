import { canonicalUrl } from '~/utils/seo';

// The standing public pages. Member profiles, the drop log, bingo boards and
// individual events are left out to match the Disallow rules in robots.txt.
const INDEXED_PATHS = [
  '/',
  '/about',
  '/users',
  '/personal-bests',
  '/slayer',
  '/drop-stats',
  '/collection-log',
  '/events',
  '/tile-race',
  '/bounties',
  '/monthly-winners',
  '/clan-firsts',
];

export function loader() {
  const urls = INDEXED_PATHS.map(
    path => `  <url><loc>${canonicalUrl(path)}</loc></url>`,
  ).join('\n');

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'max-age=3600',
      },
    },
  );
}
