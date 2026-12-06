import { describe, expect, it } from 'vitest';
import {
  buildItemNameIndex,
  canonicalItemNames,
  editDistance,
  isPartialItemKey,
  itemKey,
  sameItemKey,
} from './item-match';

describe('itemKey', () => {
  it('ignores case, punctuation and spacing', () => {
    expect(itemKey("  Vorkath's   Head. ")).toBe('vorkaths head');
    expect(itemKey('Tumeken’s shadow (uncharged)')).toBe(
      'tumekens shadow uncharged',
    );
  });
});

describe('editDistance', () => {
  it('counts inserts, deletes and substitutions', () => {
    expect(editDistance('tassets', 'tassets')).toBe(0);
    expect(editDistance('tassets', 'tasets')).toBe(1);
    expect(editDistance('tassets', 'tassetss')).toBe(1);
    expect(editDistance('boots', 'bolts')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('abc', '')).toBe(3);
  });

  it('counts two swapped neighbours as one edit', () => {
    expect(editDistance('bandos', 'bandso')).toBe(1);
    expect(editDistance('twisted bow', 'twsited bow')).toBe(1);
  });
});

describe('sameItemKey', () => {
  it('forgives a typo or two in a long name', () => {
    expect(sameItemKey('bandos tassets', 'bandos tasets')).toBe(true);
    expect(sameItemKey('bandos tassets', 'bandso tasets')).toBe(true);
    expect(sameItemKey('dragon warhammer', 'dragon warhamer')).toBe(true);
  });

  it('forgives a plural', () => {
    expect(sameItemKey('zulrahs scales', 'zulrahs scale')).toBe(true);
  });

  it('keeps different items apart', () => {
    expect(sameItemKey('crystal armour seed', 'crystal weapon seed')).toBe(
      false,
    );
    expect(
      sameItemKey('crystal weapon seed', 'enhanced crystal weapon seed'),
    ).toBe(false);
    expect(sameItemKey('dharoks platebody', 'dharoks platelegs')).toBe(false);
    expect(sameItemKey('bandos hilt', 'armadyl hilt')).toBe(false);
  });

  it('never merges names whose numbers differ', () => {
    expect(sameItemKey('godsword shard 1', 'godsword shard 2')).toBe(false);
    expect(sameItemKey('godsword shard 1', 'godsword shrad 1')).toBe(true);
  });

  it('allows no typo in a very short name', () => {
    expect(sameItemKey('whip', 'ship')).toBe(false);
    expect(sameItemKey('whip', 'whip')).toBe(true);
  });
});

describe('canonicalItemNames', () => {
  it('maps every spelling of an item to its most common one', () => {
    const names = canonicalItemNames([
      'bandos tasets',
      'Bandos tassets',
      'Bandos Tassets.',
      'Bandos tassets',
      'Bandos chestplate',
    ]);
    expect(names.get('bandos tasets')).toBe('Bandos tassets');
    expect(names.get('Bandos Tassets.')).toBe('Bandos tassets');
    expect(names.get('Bandos tassets')).toBe('Bandos tassets');
    expect(names.get('Bandos chestplate')).toBe('Bandos chestplate');
    expect(new Set(names.values()).size).toBe(2);
  });

  it('breaks a tie on the spelling seen first and capitalises it', () => {
    const names = canonicalItemNames(['vorkaths head', "Vorkath's head"]);
    expect(names.get("Vorkath's head")).toBe('Vorkaths head');
  });

  it('does not chain one name into another through typos', () => {
    // Each spelling is a typo from the one before, but the last is three
    // edits from the name they are all compared against
    const names = canonicalItemNames([
      'dragon warhammer',
      'dragon warhammer',
      'dragon warhamer',
      'dragon warhamr',
      'dragon wrhamr',
    ]);
    expect(names.get('dragon warhamr')).toBe('Dragon warhammer');
    expect(names.get('dragon wrhamr')).toBe('Dragon wrhamr');
  });

  it('merges real items a typo apart, which is why callers compare per tile', () => {
    const names = canonicalItemNames(['Dragon boots', 'Dragon bolts']);
    expect(new Set(names.values()).size).toBe(1);
  });

  it('leaves blank names out', () => {
    expect(canonicalItemNames(['', '  ']).size).toBe(0);
  });
});

describe('isPartialItemKey', () => {
  it('reads a shortened name as part of the full one', () => {
    expect(isPartialItemKey('tassets', 'bandos tassets')).toBe(true);
    expect(isPartialItemKey('tasets', 'bandos tassets')).toBe(true);
    expect(isPartialItemKey('shadow', 'tumekens shadow uncharged')).toBe(true);
  });

  it('needs every word to be in the longer name', () => {
    expect(isPartialItemKey('armadyl tassets', 'bandos tassets plz')).toBe(
      false,
    );
    expect(isPartialItemKey('bandos tassets', 'bandos tassets')).toBe(false);
    expect(isPartialItemKey('bandos tassets', 'tassets')).toBe(false);
  });

  it('does not take filler words for a name', () => {
    expect(isPartialItemKey('of the', 'ring of the gods')).toBe(false);
  });
});

describe('canonicalItemNames with real item names', () => {
  const index = buildItemNameIndex([
    'Bandos tassets',
    'Bandos chestplate',
    'Bandos hilt',
    'Armadyl hilt',
    'Crystal armour seed',
    'Crystal weapon seed',
    'Enhanced crystal weapon seed',
    'Dragon boots',
    'Dragon bolts',
    "Vorkath's head",
  ]);
  const named = (raw: string[]) => canonicalItemNames(raw, index);

  it('folds shorthand into the one name it is short for', () => {
    const names = named(['tassets', 'Bandos tassets', 'bandos chestplate']);
    expect(names.get('tassets')).toBe('Bandos tassets');
    expect(names.get('bandos chestplate')).toBe('Bandos chestplate');
  });

  it('folds shorthand even when nobody typed the full name right', () => {
    const names = named(['tassets', 'tassets', 'bandos tasets']);
    expect(new Set(names.values()).size).toBe(1);
  });

  it('folds a name with extra words into the real item', () => {
    const names = named(['Bandos tassets', 'bandos tassets from my 3rd kc']);
    expect(names.get('bandos tassets from my 3rd kc')).toBe('Bandos tassets');
  });

  it('follows shorthand through to the longest spelling', () => {
    const names = named(['tassets', 'bandos tassets', 'bandos tassets lol']);
    expect(new Set(names.values())).toEqual(new Set(['Bandos tassets']));
  });

  it('shows the real name however it was typed', () => {
    expect(named(['vorkaths head']).get('vorkaths head')).toBe(
      "Vorkath's head",
    );
    // The typo is the more common spelling, but one of them is the real name
    expect(
      named(['bandos tasets', 'bandos tasets', 'bandos tassets']).get(
        'bandos tasets',
      ),
    ).toBe('Bandos tassets');
  });

  it('does not look a lone misspelling up against every item in the game', () => {
    expect(named(['bandos tasets']).get('bandos tasets')).toBe('Bandos tasets');
  });

  it('keeps two real items apart even when one name is inside the other', () => {
    const names = named([
      'Crystal weapon seed',
      'Enhanced crystal weapon seed',
      'crystal weapon seed',
    ]);
    expect(names.get('crystal weapon seed')).toBe('Crystal weapon seed');
    expect(names.get('Enhanced crystal weapon seed')).toBe(
      'Enhanced crystal weapon seed',
    );
  });

  it('keeps two real items apart even when they are a typo apart', () => {
    const names = named(['Dragon boots', 'Dragon bolts']);
    expect(new Set(names.values()).size).toBe(2);
  });

  it('leaves shorthand that could mean two items as typed', () => {
    const names = named(['hilt', 'Bandos hilt', 'Armadyl hilt']);
    expect(names.get('hilt')).toBe('Hilt');
    const seeds = named(['seed', 'Crystal armour seed', 'Crystal weapon seed']);
    expect(seeds.get('seed')).toBe('Seed');
  });

  it('takes shorthand for the only item it could be', () => {
    expect(named(['hilt', 'Bandos hilt']).get('hilt')).toBe('Bandos hilt');
  });
});

describe('canonicalItemNames without real item names', () => {
  it('does not guess at shorthand', () => {
    const names = canonicalItemNames(['tassets', 'Bandos tassets']);
    expect(new Set(names.values()).size).toBe(2);
  });
});
