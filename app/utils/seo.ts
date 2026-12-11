import { type MetaDescriptor } from 'react-router';

export const SITE_URL = 'https://sanguine-osrs.com';

const SITE_NAME = 'Sanguine PvM';
const SITE_TITLE = `${SITE_NAME} – OSRS Clan`;
const SHARE_IMAGE_URL = `${SITE_URL}/SanguinePersonalBanner.png`;
const DISCORD_INVITE_URL = 'https://discord.gg/sanguine';

export const canonicalUrl = (pathname: string) =>
  `${SITE_URL}${pathname.replace(/(.)\/+$/, '$1')}`;

type PageMeta = {
  /** The page's own name. The home page omits it and carries the site title alone. */
  title?: string;
  description: string;
  pathname: string;
};

/**
 * React Router renders only the deepest route's meta, so every page returns the full
 * set: its title and description plus the canonical link and share-card tags.
 */
export const pageMeta = ({
  title,
  description,
  pathname,
}: PageMeta): MetaDescriptor[] => {
  const url = canonicalUrl(pathname);
  const shareTitle = title ?? SITE_TITLE;

  return [
    { title: title ? `${title} | ${SITE_TITLE}` : SITE_TITLE },
    { name: 'description', content: description },
    { tagName: 'link', rel: 'canonical', href: url },

    { property: 'og:title', content: shareTitle },
    { property: 'og:description', content: description },
    { property: 'og:url', content: url },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: SITE_NAME },
    { property: 'og:image', content: SHARE_IMAGE_URL },
    { property: 'og:image:width', content: '600' },
    { property: 'og:image:height', content: '240' },

    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: shareTitle },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: SHARE_IMAGE_URL },
  ];
};

/**
 * Schema.org data for the home page: names the site for search results and
 * ties the clan's Discord and tracker pages to it as official profiles.
 */
export const clanStructuredData = ({
  description,
  trackerUrls,
}: {
  description: string;
  trackerUrls: string[];
}): MetaDescriptor[] => [
  {
    'script:ld+json': {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      alternateName: 'Sanguine',
      url: canonicalUrl('/'),
    },
  },
  {
    'script:ld+json': {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      alternateName: 'Sanguine',
      description,
      url: canonicalUrl('/'),
      logo: `${SITE_URL}/sanguine_icon.png`,
      sameAs: [DISCORD_INVITE_URL, ...trackerUrls],
    },
  },
];
