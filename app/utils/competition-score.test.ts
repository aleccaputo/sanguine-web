import { describe, expect, it } from 'vitest';
import {
  competitionScore,
  describeScore,
  metricsBesideScore,
  uncountedMetrics,
} from './competition-score';

const HOURS = { label: 'Hours', metrics: ['ehb', 'ehp'] };
const EHB_ONLY = { label: 'EHB', metrics: ['ehb'] };

describe('competitionScore', () => {
  it("keeps WOM's total when the competition has no override", () => {
    expect(
      competitionScore(931.5, { brutus: 922, ehb: 9.495 }, undefined),
    ).toBe(931.5);
  });

  it('adds only the metrics the override names', () => {
    expect(
      competitionScore(931.5, { brutus: 922, ehp: 0.005, ehb: 9.495 }, HOURS),
    ).toBeCloseTo(9.5);
  });

  it('counts a metric the participant has no gain on as zero', () => {
    expect(competitionScore(244, { brutus: 244, ehb: 4.926 }, HOURS)).toBe(
      4.926,
    );
    expect(competitionScore(0, {}, HOURS)).toBe(0);
  });
});

describe('uncountedMetrics', () => {
  it('lists the metrics left out of the total', () => {
    expect(
      uncountedMetrics(
        [{ metric: 'brutus' }, { metric: 'ehp' }, { metric: 'ehb' }],
        HOURS,
      ),
    ).toEqual(['brutus']);
  });

  it('is empty when every metric counts', () => {
    expect(
      uncountedMetrics([{ metric: 'ehp' }, { metric: 'ehb' }], HOURS),
    ).toEqual([]);
  });
});

describe('metricsBesideScore', () => {
  const metrics = [{ metric: 'brutus' }, { metric: 'ehp' }, { metric: 'ehb' }];

  it('shows every metric beside a summed total', () => {
    expect(metricsBesideScore(metrics, HOURS)).toEqual([
      'brutus',
      'ehp',
      'ehb',
    ]);
    expect(metricsBesideScore(metrics, undefined)).toEqual([
      'brutus',
      'ehp',
      'ehb',
    ]);
  });

  it('does not repeat a total that is one metric', () => {
    expect(metricsBesideScore(metrics, EHB_ONLY)).toEqual(['brutus', 'ehp']);
  });
});

describe('describeScore', () => {
  it('names what counts and what does not', () => {
    expect(
      describeScore(
        [{ metric: 'brutus' }, { metric: 'ehp' }, { metric: 'ehb' }],
        HOURS,
      ),
    ).toBe('Hours is EHB + EHP. Brutus is tracked but does not count.');
  });

  it('names the one metric a total is, and everything beside it', () => {
    expect(
      describeScore(
        [{ metric: 'brutus' }, { metric: 'ehp' }, { metric: 'ehb' }],
        EHB_ONLY,
      ),
    ).toBe('Ranked on EHB. Brutus and EHP are tracked but do not count.');
  });

  it('says nothing about uncounted metrics when every one counts', () => {
    expect(describeScore([{ metric: 'ehb' }, { metric: 'ehp' }], HOURS)).toBe(
      'Hours is EHB + EHP.',
    );
  });
});
