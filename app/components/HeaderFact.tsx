import type { ReactNode } from 'react';

/** One labelled figure in a page header's summary line. */
export function HeaderFact({
  label,
  hint,
  children,
}: {
  label: string;
  /** Qualifies the figure, after it */
  hint?: string;
  children: ReactNode;
}) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-gray-500">{label}</span>{' '}
      <span className="text-gray-100">{children}</span>
      {hint && <span className="text-gray-500"> {hint}</span>}
    </span>
  );
}
