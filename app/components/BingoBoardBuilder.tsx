import { useState } from 'react';
import { Box, Flex, Text } from '@radix-ui/themes';
import { Button } from '~/components/button';
import { Input } from '~/components/input';
import { Label } from '~/components/label';
import { TileArt } from '~/components/TileArt';
import { TileImagePicker } from '~/components/TileImagePicker';
import { WholeNumberInput } from '~/components/WholeNumberInput';
import {
  BINGO_MAX_TIERS,
  describeBingoTiers,
  IBingoTierInput,
  IBingoTileInput,
  neighbourIndex,
  newBingoTile,
  swapBingoTiles,
  tierProblem,
} from '~/utils/bingo-board';
import { getTileImageUrl } from '~/utils/tile-race-images';

/**
 * Click-to-build bingo grid: every cell is a tile, clicking one opens it for
 * editing below the grid. The grid is always full (size x size), so there is
 * no add or delete — a tile is filled in, moved, or cleared back to blank.
 */
interface IBingoBoardBuilderProps {
  size: number;
  tiles: IBingoTileInput[];
  onChange: (tiles: IBingoTileInput[]) => void;
  /**
   * Live edits: ids of tiles some team has approved or waiting drops on. Those
   * can be edited and moved but not cleared — clearing swaps in a new tile,
   * and the events API refuses to drop a tile teams have progress on.
   */
  lockedTileIds?: Set<string>;
}

const LOCKED_HINT =
  'A team has drops on this tile — edit or move it, don’t clear it';

const isLocked = (tile: IBingoTileInput, lockedTileIds?: Set<string>) =>
  tile.id !== undefined && !!lockedTileIds?.has(tile.id);

const MOVES = [
  { direction: 'up', label: '▲' },
  { direction: 'down', label: '▼' },
  { direction: 'left', label: '◀' },
  { direction: 'right', label: '▶' },
] as const;

export function BingoBoardBuilder({
  size,
  tiles,
  onChange,
  lockedTileIds,
}: IBingoBoardBuilderProps) {
  const [selected, setSelected] = useState<number | null>(null);

  // A resize can leave the selection pointing past the end of the grid
  const selectedIndex =
    selected !== null && selected < tiles.length ? selected : null;
  const selectedTile = selectedIndex !== null ? tiles[selectedIndex] : null;
  const selectedLocked =
    !!selectedTile && isLocked(selectedTile, lockedTileIds);

  const patchTile = (index: number, patch: Partial<IBingoTileInput>) =>
    onChange(
      tiles.map((tile, i) => (i === index ? { ...tile, ...patch } : tile)),
    );

  const moveTile = (index: number, target: number) => {
    onChange(swapBingoTiles(tiles, index, target));
    setSelected(target);
  };

  return (
    <Box>
      <Box className="overflow-x-auto">
        <div
          className="grid max-w-3xl gap-1"
          style={{
            gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
            // Keeps cells readable on a phone: the grid scrolls instead of crushing
            minWidth: `${size * 5.5}rem`,
          }}
        >
          {tiles.map((tile, index) => (
            <BingoCell
              key={index}
              tile={tile}
              index={index}
              selected={index === selectedIndex}
              locked={isLocked(tile, lockedTileIds)}
              onSelect={() =>
                setSelected(index === selectedIndex ? null : index)
              }
            />
          ))}
        </div>
      </Box>

      {selectedTile && selectedIndex !== null && (
        <Box
          mt="3"
          className="border-t-2 border-t-sanguine-red bg-sanguine-red/[0.04] p-3"
        >
          <Flex align="center" justify="between" gap="3" wrap="wrap">
            <Text size="4" className="text-osrs-orange">
              Tile {selectedIndex + 1}{' '}
              <span className="text-gray-500">
                · row {Math.floor(selectedIndex / size) + 1}, column{' '}
                {(selectedIndex % size) + 1}
              </span>
            </Text>
            <Flex gap="2" wrap="wrap" align="center">
              <Text size="3" className="text-gray-500">
                Move
              </Text>
              {MOVES.map(({ direction, label }) => {
                const target = neighbourIndex(size, selectedIndex, direction);
                return (
                  <Button
                    key={direction}
                    type="button"
                    aria-label={`Move tile ${direction}`}
                    title={`Swap with the tile ${direction === 'up' ? 'above' : direction === 'down' ? 'below' : `to the ${direction}`}`}
                    disabled={target === null}
                    onClick={() =>
                      target !== null && moveTile(selectedIndex, target)
                    }
                  >
                    {label}
                  </Button>
                );
              })}
              <Button
                variant="danger"
                type="button"
                disabled={selectedLocked}
                title={
                  selectedLocked ? LOCKED_HINT : 'Reset this tile to blank'
                }
                onClick={() =>
                  onChange(
                    tiles.map((tile, i) =>
                      i === selectedIndex ? newBingoTile() : tile,
                    ),
                  )
                }
              >
                Clear tile
              </Button>
            </Flex>
          </Flex>
          {selectedLocked && (
            <Text size="3" className="mt-2 block text-gray-500">
              {LOCKED_HINT}.
            </Text>
          )}
          <Flex mt="3" gap="4" wrap="wrap" align="end">
            <div className="flex min-w-64 flex-1 flex-col gap-1.5">
              <Label className="text-lg" htmlFor="bingoTileName">
                Tile name
              </Label>
              <Input
                id="bingoTileName"
                value={selectedTile.name}
                onChange={e =>
                  patchTile(selectedIndex, { name: e.target.value })
                }
                placeholder="Gauntlet seeds"
                className="text-lg"
                maxLength={100}
              />
            </div>
            <div className="flex min-w-64 flex-1 flex-col gap-1.5">
              <Label className="text-lg" htmlFor="bingoTileDescription">
                Description (optional)
              </Label>
              <Input
                id="bingoTileDescription"
                value={selectedTile.description ?? ''}
                onChange={e =>
                  patchTile(selectedIndex, {
                    description: e.target.value || undefined,
                  })
                }
                placeholder="Armour, weapon, or enhanced seeds all count"
                className="text-lg"
                maxLength={500}
              />
            </div>
            <div className="flex min-w-64 flex-col gap-1.5">
              <Label className="text-lg" htmlFor="bingoTileImage">
                Image (optional)
              </Label>
              <TileImagePicker
                id="bingoTileImage"
                value={selectedTile.imageUrl}
                onChange={imageUrl => patchTile(selectedIndex, { imageUrl })}
              />
            </div>
          </Flex>
          <TierEditor
            tiers={selectedTile.tiers}
            onChange={tiers => patchTile(selectedIndex, { tiers })}
          />
        </Box>
      )}
    </Box>
  );
}

/**
 * A tile's tiers: how many approved drops reach each one and what the tile is
 * worth there. One tier is an ordinary all-or-nothing tile; more give partial
 * credit on the way to the last.
 */
function TierEditor({
  tiers,
  onChange,
}: {
  tiers: IBingoTierInput[];
  onChange: (tiers: IBingoTierInput[]) => void;
}) {
  const problem = tierProblem(tiers);
  const patchTier = (index: number, patch: Partial<IBingoTierInput>) =>
    onChange(
      tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)),
    );
  const last = tiers[tiers.length - 1];

  return (
    <Box mt="4">
      <Text as="p" size="4" className="text-osrs-orange">
        {tiers.length === 1 ? 'Scoring' : `Scoring · ${tiers.length} tiers`}
      </Text>
      <Text as="p" size="3" className="text-gray-500">
        {tiers.length === 1
          ? 'All or nothing. Add a tier to give points for progress along the way.'
          : 'The tile is worth the points of the highest tier a team has reached, not the tiers added together.'}
      </Text>
      <Flex direction="column" gap="2" mt="2">
        {tiers.map((tier, index) => (
          <Flex key={index} gap="2" align="center" wrap="wrap">
            <Text size="3" className="w-14 text-gray-400">
              {tiers.length === 1 ? 'Tile' : `Tier ${index + 1}`}
            </Text>
            <WholeNumberInput
              aria-label={`Tier ${index + 1} drops needed`}
              min={1}
              max={1000}
              value={tier.quantity}
              onChange={quantity => patchTier(index, { quantity })}
              className="h-9 w-24 px-2 py-0 text-base"
            />
            <Text size="3" className="text-gray-400">
              drop{tier.quantity === 1 ? '' : 's'} for
            </Text>
            <WholeNumberInput
              aria-label={`Tier ${index + 1} points`}
              min={0}
              max={100000}
              value={tier.points}
              onChange={points => patchTier(index, { points })}
              className="h-9 w-24 px-2 py-0 text-base"
            />
            <Text size="3" className="text-gray-400">
              pt{tier.points === 1 ? '' : 's'}
            </Text>
            {tiers.length > 1 && (
              <Button
                variant="danger"
                type="button"
                onClick={() => onChange(tiers.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            )}
          </Flex>
        ))}
      </Flex>
      {problem && (
        <Text as="p" size="3" className="mt-2 text-red-400">
          {problem}
        </Text>
      )}
      {tiers.length < BINGO_MAX_TIERS && (
        <Box mt="2">
          <Button
            type="button"
            onClick={() =>
              // Starts as a valid step up: one more drop, same points
              onChange([
                ...tiers,
                { quantity: last.quantity + 1, points: last.points },
              ])
            }
          >
            ＋ Add tier
          </Button>
        </Box>
      )}
    </Box>
  );
}

/**
 * The bonus for a completed row, column, or diagonal, one input per tier the
 * board can reach. `lineBonuses` must already be fitted to `tierCount` (see
 * fitLineBonuses) or be empty for "no bonus".
 */
export function BingoLineBonusFields({
  tierCount,
  lineBonuses,
  onChange,
}: {
  tierCount: number;
  lineBonuses: number[];
  onChange: (lineBonuses: number[]) => void;
}) {
  const values = Array.from(
    { length: tierCount },
    (_, t) => lineBonuses[t] ?? lineBonuses.at(-1) ?? 0,
  );
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-lg" htmlFor="bingoBonus1">
        Bingo bonus (full row, column, or diagonal)
      </Label>
      <Flex gap="3" wrap="wrap" align="center">
        {values.map((bonus, t) => (
          <Flex key={t} gap="2" align="center">
            {tierCount > 1 && (
              <Text size="3" className="text-gray-400">
                Tier {t + 1}
              </Text>
            )}
            <WholeNumberInput
              id={`bingoBonus${t + 1}`}
              aria-label={`Bingo bonus at tier ${t + 1}`}
              min={0}
              max={100000}
              value={bonus}
              onChange={next =>
                onChange(values.map((value, i) => (i === t ? next : value)))
              }
              className="h-9 w-24 px-2 py-0 text-base"
            />
            <Text size="3" className="text-gray-400">
              pts
            </Text>
          </Flex>
        ))}
      </Flex>
      <Text size="3" className="text-gray-500">
        {tierCount > 1
          ? 'A line earns the tier every tile on it has reached. Finished tiles count at every tier. 0 everywhere means no bonus.'
          : 'Paid once per completed line. 0 means no bonus.'}
      </Text>
    </div>
  );
}

const CELL_BASE =
  'relative flex aspect-square cursor-pointer flex-col items-center justify-center overflow-hidden rounded-sm border p-1 text-center';

function BingoCell({
  tile,
  index,
  selected,
  locked,
  onSelect,
}: {
  tile: IBingoTileInput;
  index: number;
  selected: boolean;
  locked: boolean;
  onSelect: () => void;
}) {
  const named = tile.name.trim() !== '';
  const imageUrl =
    tile.imageUrl ??
    (named ? getTileImageUrl(tile.name, tile.description) : null);
  const broken = tierProblem(tile.tiers) !== null;

  return (
    <button
      type="button"
      onClick={onSelect}
      title={
        named
          ? `${tile.name} — ${describeBingoTiers(tile.tiers)}${tile.description ? `\n${tile.description}` : ''}`
          : 'Unnamed tile — click to fill it in'
      }
      className={`${CELL_BASE} ${
        selected
          ? 'border-sanguine-red bg-sanguine-red/10'
          : broken
            ? 'border-red-500/70 bg-gray-900 hover:border-red-400'
            : named
              ? 'border-gray-800 bg-gray-900 hover:border-gray-500'
              : 'border-dashed border-gray-600 bg-gray-900 hover:border-gray-400'
      }`}
    >
      {imageUrl && <TileArt src={imageUrl} />}
      <span className="absolute left-1 top-0.5 text-[11px] text-gray-600">
        {index + 1}
      </span>
      <span className="absolute right-1 top-0.5 text-[11px] text-osrs-gold">
        {tile.tiers.length > 1
          ? `${tile.tiers.length} tiers`
          : tile.tiers[0].quantity > 1
            ? `×${tile.tiers[0].quantity}`
            : ''}
      </span>
      <span className="absolute bottom-0.5 left-1 text-[11px] text-gray-400">
        {tile.tiers.at(-1)?.points ?? 0} pts
      </span>
      {locked && (
        <span
          className="absolute bottom-0.5 right-1 text-[11px] text-green-400"
          title={LOCKED_HINT}
          aria-label="A team has drops on this tile"
        >
          📍
        </span>
      )}
      {/* relative lifts the label above the absolutely-positioned artwork */}
      <span
        className={`relative text-[13px] leading-tight ${named ? 'text-gray-200' : 'text-gray-500'}`}
      >
        {named ? tile.name : '(unnamed)'}
      </span>
    </button>
  );
}
