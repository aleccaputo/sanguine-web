import type { ICompetitionScoreOverride } from './competition-score';

/**
 * Discord IDs to exclude from event participant maps, leaderboards, and charts.
 * Add entries here to hide a member from all event displays.
 */
export const EVENTS_EXCLUDED_DISCORD_IDS = new Set(['189862407340949504']);

/**
 * Competitions that live outside the clan's WOM group list (one-off bingos and
 * inter-clan events), fetched by id and merged into competition listings.
 * Order matters for the events page: the first entry leads the list, the rest
 * are appended after the group competitions in this order.
 */
export const SPECIAL_COMPETITION_IDS = [
  168864, // Sanguine December Bingo 2026
  144882, // Gotta Boss 'Em All (2026)
  128016, // Sanguine February 2026
  121056, // Star Collectors v2
  107621, // Fall 2025 Bingo
  101103, // Coalition Bingo
  79514, // Star Bingo
  46594, // RNG Bingo
];

/**
 * The WOM competition that runs alongside the bingo on /bingo, whose event page
 * the bingo page links to and whose gains /bingo/stats reads as time played. It
 * belongs to one bingo: replace it (or set it to null) when the next bingo is
 * set up, or the stats page credits the new bingo with the old one's hours.
 */
export const BINGO_COMPETITION_ID: number | null = 168864; // Sanguine December Bingo 2026

/**
 * Competitions whose event page ranks on its own total instead of WOM's. WOM
 * adds a multi-metric competition's metrics as they are, so a kill count beside
 * hour-based metrics decides the whole board: the bingo tracks Brutus for fun,
 * and 900 kills would outrank any amount of EHB. A metric left out of `metrics`
 * keeps its column and sort chip; it just stops counting toward the total.
 * The bingo ranks on EHB alone: EHP is hours too, but skilling hours and
 * bossing hours are not one number, so it sits beside EHB rather than in it.
 */
export const COMPETITION_SCORE_OVERRIDES: Record<
  number,
  ICompetitionScoreOverride
> = {
  168864: { label: 'EHB', metrics: ['ehb'] }, // Sanguine December Bingo 2026
};
