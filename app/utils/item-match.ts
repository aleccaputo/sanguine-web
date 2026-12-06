// Grouping free-text item names that mean the same item. Submitters type what
// dropped, so one item arrives as "Bandos tassets", "bandos tasets", "tassets"
// and "Bandos Tassets." and has to count once.
//
// Spellings are compared with each other: equal once cleaned up, a typo apart,
// or one a shortened form of the other. Callers should only compare names that
// could plausibly be the same item (one bingo tile's drops): "tassets" is only
// safe to read as Bandos tassets among the handful of names on its tile.
//
// A list of real item names, when the caller has one, keeps real items apart.
// "Crystal weapon seed" reads as a shortened "Enhanced crystal weapon seed"
// and "Dragon boots" is a typo from "Dragon bolts"; knowing all four are real
// names is the only way to tell those from shorthand and typos.

/** What two spellings are compared on: case, punctuation and spacing ignored. */
export const itemKey = (raw: string): string =>
  raw
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Real item names by their key, for telling a real name from shorthand. */
export type ItemNameIndex = ReadonlyMap<string, string>;

export const buildItemNameIndex = (names: string[]): Map<string, string> =>
  new Map(names.map(name => [itemKey(name), name]));

const NO_ITEM_NAMES: ItemNameIndex = new Map();

/**
 * Edits (insert, delete, substitute, swap two neighbours) to turn one string
 * into the other.
 */
export const editDistance = (a: string, b: string): number => {
  const firstRow = Array.from({ length: b.length + 1 }, (_, j) => j);
  return [...a].reduce(
    ({ above, twoAbove }, charA, i) => {
      const row = [...b].reduce<number[]>(
        (cells, charB, j) => {
          const best = Math.min(
            cells[j] + 1,
            above[j + 1] + 1,
            above[j] + (charA === charB ? 0 : 1),
          );
          const swapped =
            i > 0 && j > 0 && charA === b[j - 1] && a[i - 1] === charB;
          return [
            ...cells,
            swapped ? Math.min(best, twoAbove[j - 1] + 1) : best,
          ];
        },
        [i + 1],
      );
      return { above: row, twoAbove: above };
    },
    { above: firstRow, twoAbove: firstRow },
  ).above[b.length];
};

// A short name has no room for a typo that is still recognisably the same word
const allowedEdits = (length: number): number =>
  length < 5 ? 0 : length < 10 ? 1 : 2;

const digitsOf = (key: string): string => key.replace(/\D/g, '');

/**
 * Whether two cleaned-up names are the same item by spelling alone. Numbers
 * must agree exactly: "Godsword shard 1" and "Godsword shard 2" are one edit
 * apart and not the same thing.
 */
export const sameItemKey = (a: string, b: string): boolean =>
  a === b ||
  (digitsOf(a) === digitsOf(b) &&
    editDistance(a, b) <= allowedEdits(Math.min(a.length, b.length)));

// Words too common to identify an item on their own
const FILLER_WORDS = new Set(['of', 'the', 'and', 'a', 'an']);

/**
 * Whether `short` reads as part of `long`: fewer words, every one of them (a
 * typo allowed) a word of the longer name. "tasets" is part of "bandos
 * tassets"; so is "crystal weapon seed" of "enhanced crystal weapon seed",
 * which is why real names are checked before this is trusted.
 */
export const isPartialItemKey = (short: string, long: string): boolean => {
  const shortWords = short.split(' ');
  const longWords = long.split(' ');
  return (
    shortWords.length < longWords.length &&
    shortWords.some(word => word.length >= 3 && !FILLER_WORDS.has(word)) &&
    shortWords.every(word => longWords.some(other => sameItemKey(word, other)))
  );
};

/** Spellings that are one item; `keys[0]` is the most used. */
interface IItemGroup {
  keys: string[];
  /** The key that is a real item's name, once one of the spellings is */
  realKey: string | null;
}

const joinGroup = (
  groups: IItemGroup[],
  at: number,
  joining: IItemGroup,
): IItemGroup[] =>
  groups.map((group, i) =>
    i === at
      ? {
          keys: [...group.keys, ...joining.keys],
          realKey: group.realKey ?? joining.realKey,
        }
      : group,
  );

// Two real item names are two items, however alike they are spelled
const bothReal = (a: IItemGroup, b: IItemGroup): boolean =>
  a.realKey !== null && b.realKey !== null;

/**
 * Typos: each spelling joins the most-used spelling it matches rather than
 * any spelling in the group, so a chain of typos can't walk one item into
 * another.
 */
const groupTypos = (keysByUse: string[], index: ItemNameIndex): IItemGroup[] =>
  keysByUse.reduce<IItemGroup[]>((groups, key) => {
    const own = { keys: [key], realKey: index.has(key) ? key : null };
    const at = groups.findIndex(
      group => sameItemKey(group.keys[0], key) && !bothReal(group, own),
    );
    return at < 0 ? [...groups, own] : joinGroup(groups, at, own);
  }, []);

/**
 * Shorthand: a group joins the one longer name it is part of. Longest names
 * go first so "tassets" finds "bandos tassets" already settled; a name that
 * could be short for two different items ("hilt" beside a Bandos and an
 * Armadyl hilt) is ambiguous and stays as typed.
 */
const groupShorthand = (groups: IItemGroup[]): IItemGroup[] =>
  [...groups]
    .sort((a, b) => b.keys[0].split(' ').length - a.keys[0].split(' ').length)
    .reduce<IItemGroup[]>((settled, group) => {
      const longer = settled
        .map((_, i) => i)
        .filter(
          i =>
            !bothReal(settled[i], group) &&
            group.keys.some(short =>
              settled[i].keys.some(long => isPartialItemKey(short, long)),
            ),
        );
      return longer.length === 1
        ? joinGroup(settled, longer[0], group)
        : [...settled, group];
    }, []);

const mostCommon = (values: string[]): string =>
  values.reduce(
    (best, value) => {
      const count = values.filter(other => other === value).length;
      return count > best.count ? { value, count } : best;
    },
    { value: values[0], count: 0 },
  ).value;

const sentenceCase = (name: string): string =>
  name.charAt(0).toUpperCase() + name.slice(1);

/**
 * The name each spelling should show as. Every spelling of one item maps to
 * the item's real name when the index knows it, otherwise to its most common
 * spelling (first seen wins a tie). Blank names are left out.
 *
 * Without an index only typos are grouped: shorthand needs the real names to
 * be told from a different, shorter-named item.
 */
export const canonicalItemNames = (
  rawNames: string[],
  index: ItemNameIndex = NO_ITEM_NAMES,
): Map<string, string> => {
  const names = rawNames.map(name => name.trim()).filter(Boolean);
  const keys = names.map(itemKey);
  // Most-used spelling first; the sort is stable, so first seen breaks ties
  const keysByUse = [...new Set(keys)]
    .map(key => ({ key, uses: keys.filter(other => other === key).length }))
    .sort((a, b) => b.uses - a.uses)
    .map(({ key }) => key);
  const typoGroups = groupTypos(keysByUse, index);
  const groups = index.size > 0 ? groupShorthand(typoGroups) : typoGroups;
  const displayByKey = new Map(
    groups.flatMap(group => {
      const display =
        (group.realKey && index.get(group.realKey)) ||
        sentenceCase(
          mostCommon(names.filter((_, i) => group.keys.includes(keys[i]))),
        );
      return group.keys.map(key => [key, display] as const);
    }),
  );
  return new Map(
    names.map((name, i) => [name, displayByKey.get(keys[i]) ?? name]),
  );
};
