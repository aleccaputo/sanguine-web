// What a competition's event page ranks on. WOM's own total for a multi-metric
// competition adds the metrics as they are, so one counted in kills swamps the
// ones counted in hours; an override names the metrics that make up the score.

import { humanizeMetric } from './competition-images';

export interface ICompetitionScoreOverride {
  /** What the total is called on the page, in place of "Score" */
  label: string;
  /** WOM metric names whose gains add up to the total */
  metrics: readonly string[];
}

export const competitionScore = (
  womTotal: number,
  gainedByMetric: Record<string, number>,
  override: ICompetitionScoreOverride | undefined,
): number =>
  override
    ? override.metrics.reduce(
        (sum, metric) => sum + (gainedByMetric[metric] ?? 0),
        0,
      )
    : womTotal;

/** The competition's metrics an override leaves out of the total, in WOM's order */
export const uncountedMetrics = (
  compMetrics: readonly { metric: string }[],
  override: ICompetitionScoreOverride,
): string[] =>
  compMetrics
    .map(({ metric }) => metric)
    .filter(metric => !override.metrics.includes(metric));

/**
 * The metrics that get a column of their own beside the total, in WOM's
 * order. A total made of one metric is that metric's column already, so it is
 * not shown twice.
 */
export const metricsBesideScore = (
  compMetrics: readonly { metric: string }[],
  override: ICompetitionScoreOverride | undefined,
): string[] =>
  compMetrics
    .map(({ metric }) => metric)
    .filter(
      metric =>
        !(override?.metrics.length === 1 && override.metrics[0] === metric),
    );

const listOf = (names: string[]): string =>
  new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(
    names,
  );

/**
 * One line saying what an overridden total is made of and which of the
 * competition's metrics sit beside it uncounted.
 */
export const describeScore = (
  compMetrics: readonly { metric: string }[],
  override: ICompetitionScoreOverride,
): string => {
  const counted = override.metrics.map(humanizeMetric);
  const uncounted = uncountedMetrics(compMetrics, override).map(humanizeMetric);
  return [
    counted.length === 1
      ? `Ranked on ${counted[0]}.`
      : `${override.label} is ${counted.join(' + ')}.`,
    ...(uncounted.length > 0
      ? [
          `${listOf(uncounted)} ${
            uncounted.length === 1
              ? 'is tracked but does'
              : 'are tracked but do'
          } not count.`,
        ]
      : []),
  ].join(' ');
};
