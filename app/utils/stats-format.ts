// Small formatters the event stats pages (tile race, bingo) share.

/** "Dec 5". UTC pinned so the server render and every viewer's hydration agree. */
export const formatUtcDate = (iso: string | null): string =>
  iso
    ? new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      })
    : '';

/** "Dec 5 to Dec 14, 2026" */
export const formatUtcDateRange = (start: string, end: string): string =>
  `${formatUtcDate(start)} to ${new Date(end).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })}`;

export const plural = (count: number, noun: string): string =>
  `${noun}${count === 1 ? '' : 's'}`;
