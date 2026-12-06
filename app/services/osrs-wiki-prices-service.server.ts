import { untradeableItems } from '~/utils/untradable-items';
import { toTitleCase } from '~/utils/string-helpers';
import { createLogger } from '~/utils/logger.server';
import { httpError, trackOutbound } from '~/utils/outbound.server';

import { wikiItemIconUrl, type OSRSItem } from '~/utils/osrs-item';

// Re-exported so server-side importers can keep a single import; client code
// must import these from `~/utils/osrs-item` directly.
export { wikiItemIconUrl };
export type { OSRSItem };

interface PricesResponseData {
  data: {
    [itemId: string]: {
      high: number | null;
      highTime: number | null;
      low: number | null;
      lowTime: number | null;
    };
  };
}

interface MappingItem {
  id: number;
  name: string;
}

// Pets/items whose wiki image filename doesn't match the standard `{Name}_detail.png` pattern
const customItemIcons: Record<number, string> = {
  13323:
    'https://oldschool.runescape.wiki/images/Baby_chinchompa_%28grey%29_detail.png',
  20665:
    'https://oldschool.runescape.wiki/images/Rift_guardian_%28fire%29_detail.png',
  22746:
    'https://oldschool.runescape.wiki/images/Ikkle_hydra_%28serpentine%29_detail.png',
  27590:
    'https://oldschool.runescape.wiki/images/Muphin_%28ranged%29_detail.png',
  31285: 'https://oldschool.runescape.wiki/images/Gull_detail.png',
};

const WIKI_HEADERS = {
  'User-Agent': 'sanguine-osrs.com - Clan Website (sanguine.pvm@gmail.com)',
};

const log = createLogger('osrs-wiki');

// Cache durations
const LONG_CACHE_DURATION = 24 * 60 * 60 * 1000; // 24 hours (items + mapping)
const PRICE_CACHE_DURATION = 15 * 60 * 1000; // 15 minutes

// Item cache for assembled OSRSItem objects
const itemCache: {
  [itemId: number]: { data: OSRSItem | null; timestamp: number };
} = {};

// In-flight deduplication for item fetches
const itemFetchPromises = new Map<number, Promise<OSRSItem | null>>();

// Price cache
let priceCache: { data: PricesResponseData | null; timestamp: number } = {
  data: null,
  timestamp: 0,
};
let priceFetchPromise: Promise<PricesResponseData> | null = null;

// Mapping cache (id → MappingItem)
let mappingCache: {
  data: Record<number, MappingItem> | null;
  timestamp: number;
} = { data: null, timestamp: 0 };
let mappingFetchPromise: Promise<Record<number, MappingItem>> | null = null;

/**
 * Fetches the full item mapping from the OSRS Wiki (id → name)
 */
async function fetchAllMapping(): Promise<Record<number, MappingItem>> {
  const now = Date.now();

  if (mappingCache.data && now - mappingCache.timestamp < LONG_CACHE_DURATION) {
    return mappingCache.data;
  }

  if (mappingFetchPromise) return mappingFetchPromise;

  log.info(
    { kind: 'cache', name: 'osrs-wiki-mapping', result: 'miss' },
    'cache miss (refetching mapping)',
  );
  mappingFetchPromise = trackOutbound('osrs-wiki', 'mapping', () =>
    fetch('https://prices.runescape.wiki/api/v1/osrs/mapping', {
      headers: WIKI_HEADERS,
    }).then(response => {
      if (!response.ok) {
        throw httpError(
          `Failed to fetch mapping: ${response.status} ${response.statusText}`,
          response.status,
        );
      }
      return response;
    }),
  )
    .then(async response => {
      const items: MappingItem[] = await response.json();
      const data = Object.fromEntries(
        items.map(item => [item.id, item]),
      ) as Record<number, MappingItem>;
      mappingCache = { data, timestamp: Date.now() };
      return data;
    })
    .finally(() => {
      mappingFetchPromise = null;
    });

  return mappingFetchPromise;
}

/**
 * Fetches item details with name and Wiki image URL
 */
export async function fetchOSRSItem(itemId: number): Promise<OSRSItem | null> {
  const now = Date.now();

  if (
    itemCache[itemId] &&
    now - itemCache[itemId].timestamp < LONG_CACHE_DURATION
  ) {
    return itemCache[itemId].data;
  }

  const inflight = itemFetchPromises.get(itemId);
  if (inflight) return inflight;

  // Untradeable items - use local mapping
  if (untradeableItems[itemId]) {
    const itemName = untradeableItems[itemId];
    const icon =
      itemId === 0
        ? '/sanguine_icon.png'
        : customItemIcons[itemId] ?? wikiItemIconUrl(itemName);

    const itemData: OSRSItem = {
      id: itemId,
      name: toTitleCase(itemName),
      icon,
    };
    itemCache[itemId] = { data: itemData, timestamp: now };
    return itemData;
  }

  // Tradeable items - name + icon from wiki mapping, price from wiki prices
  const fetchPromise = (async () => {
    try {
      const [mapping, pricesData] = await Promise.all([
        fetchAllMapping(),
        fetchAllPrices(),
      ]);

      const entry = mapping[itemId];
      if (!entry) return null;

      const priceInfo = pricesData.data[itemId];
      const currentPrice = priceInfo?.high || priceInfo?.low || undefined;

      const itemData: OSRSItem = {
        id: itemId,
        name: toTitleCase(entry.name),
        icon: wikiItemIconUrl(entry.name),
        price: currentPrice,
      };

      itemCache[itemId] = { data: itemData, timestamp: Date.now() };
      return itemData;
    } catch (error) {
      log.error({ err: error, itemId }, 'Error fetching item');
      return null;
    } finally {
      itemFetchPromises.delete(itemId);
    }
  })();

  itemFetchPromises.set(itemId, fetchPromise);
  return fetchPromise;
}

/**
 * Item ids for each name (lowercased keys), from the tradeable mapping plus the local
 * untradeables table. Several ids can share a name (noted/variant items). A failed mapping
 * fetch falls back to untradeables only.
 */
export async function findItemIdsByNames(
  names: string[],
): Promise<Record<string, number[]>> {
  const wanted = new Set(names.map(name => name.toLocaleLowerCase()));
  const mapping = await fetchAllMapping().catch(
    (): Record<number, MappingItem> => ({}),
  );
  const candidates = [
    ...Object.values(mapping).map(item => ({ id: item.id, name: item.name })),
    ...Object.entries(untradeableItems).map(([id, name]) => ({
      id: Number(id),
      name,
    })),
  ];
  return candidates
    .filter(item => wanted.has(item.name.toLocaleLowerCase()))
    .reduce<Record<string, number[]>>((acc, item) => {
      const key = item.name.toLocaleLowerCase();
      return { ...acc, [key]: [...(acc[key] ?? []), item.id] };
    }, {});
}

/**
 * Every item name the site knows (tradeable mapping + untradeables), for
 * telling a real item's name from shorthand or a typo in free text. Empty
 * when the wiki mapping can't be had: half a list would pass for a whole one
 * and vouch for nothing tradeable.
 */
export async function getItemNames(): Promise<string[]> {
  const mapping = await fetchAllMapping().catch(() => null);
  if (!mapping) return [];
  return [
    ...Object.values(mapping).map(item => item.name),
    // Id 0 is the generic "pet" fallback, not an item
    ...Object.entries(untradeableItems)
      .filter(([id]) => Number(id) !== 0)
      .map(([, name]) => name.charAt(0).toUpperCase() + name.slice(1)),
  ];
}

/**
 * Searches item names (tradeable mapping + untradeables) for the admin image
 * picker. Every query token must appear in the name; prefix matches rank first.
 */
export async function searchItems(
  query: string,
  limit: number,
): Promise<{ name: string; icon: string }[]> {
  const tokens = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  const mapping = await fetchAllMapping().catch(
    () => ({}) as Record<number, MappingItem>,
  );
  const candidates = [
    ...Object.values(mapping).map(item => ({ id: item.id, name: item.name })),
    ...Object.entries(untradeableItems).map(([id, name]) => ({
      id: Number(id),
      name: toTitleCase(name),
    })),
  ];

  return candidates
    .filter(item => {
      const lower = item.name.toLocaleLowerCase();
      return tokens.every(token => lower.includes(token));
    })
    .sort((a, b) => {
      const aStarts = a.name.toLocaleLowerCase().startsWith(tokens[0]) ? 0 : 1;
      const bStarts = b.name.toLocaleLowerCase().startsWith(tokens[0]) ? 0 : 1;
      return aStarts - bStarts || a.name.localeCompare(b.name);
    })
    .slice(0, limit)
    .map(item => ({
      name: item.name,
      icon: customItemIcons[item.id] ?? wikiItemIconUrl(item.name),
    }));
}

/**
 * Fetches all item prices from the OSRS Wiki API with caching
 */
async function fetchAllPrices(): Promise<PricesResponseData> {
  const now = Date.now();

  if (priceCache.data && now - priceCache.timestamp < PRICE_CACHE_DURATION) {
    return priceCache.data;
  }

  if (priceFetchPromise) return priceFetchPromise;

  log.info(
    { kind: 'cache', name: 'osrs-wiki-prices', result: 'miss' },
    'cache miss (refetching prices)',
  );
  priceFetchPromise = trackOutbound('osrs-wiki', 'latest', () =>
    fetch('https://prices.runescape.wiki/api/v1/osrs/latest', {
      headers: WIKI_HEADERS,
    }).then(response => {
      if (!response.ok) {
        throw httpError(
          `Failed to fetch prices: ${response.status} ${response.statusText}`,
          response.status,
        );
      }
      return response;
    }),
  )
    .then(async response => {
      const data = await response.json();
      priceCache = { data, timestamp: Date.now() };
      return data;
    })
    .finally(() => {
      priceFetchPromise = null;
    });

  return priceFetchPromise;
}
