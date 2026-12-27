import type { ReactNode } from 'react';
import { useLocale } from '../hooks/useLocale';

interface LogHeaderProps {
  id?: string;
  title: string;
  page: number;
  pageSize: number;
  total: number;
}

export function LogHeader({
  id,
  title,
  page,
  pageSize,
  total,
}: LogHeaderProps) {
  const { t } = useLocale();
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      <span role="status" className="text-sm text-[var(--color-muted)]">
        {t('showing')} {total ? page * pageSize + 1 : 0}-
        {Math.min((page + 1) * pageSize, total)} {t('of')} {total}
      </span>
    </div>
  );
}

interface FilterButtonProps {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}

export function FilterButton({
  active,
  onClick,
  children,
  title,
}: FilterButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={title}
      className={`rounded-full px-3 py-1 text-xs font-medium ${active ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]' : 'bg-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)]'}`}
    >
      {children}
    </button>
  );
}

interface YearFilterProps {
  label: string;
  years: number[];
  year: number | null;
  onChange: (year: number | null) => void;
}

export function YearFilter({ label, years, year, onChange }: YearFilterProps) {
  const { t } = useLocale();
  return (
    <div
      role="group"
      aria-label={label}
      className="mb-3 flex flex-wrap items-center gap-2"
    >
      {[null, ...years].map((value) => (
        <FilterButton
          key={value ?? 'all'}
          active={year === value}
          onClick={() => onChange(value)}
        >
          {value ?? t('all')}
        </FilterButton>
      ))}
    </div>
  );
}

interface LogPaginationProps {
  page: number;
  totalPages: number;
  setPage: (page: number) => void;
  previousLabel: string;
  nextLabel: string;
}

export function LogPagination({
  page,
  totalPages,
  setPage,
  previousLabel,
  nextLabel,
}: LogPaginationProps) {
  const { t } = useLocale();
  const buttonStyle =
    'text-[var(--color-muted)] transition-colors hover:text-[var(--color-text)] disabled:opacity-30';
  return (
    <div className="mt-4 flex items-center justify-between border-t border-[var(--color-border)] pt-4">
      <button
        type="button"
        aria-label={previousLabel}
        onClick={() => setPage(page - 1)}
        disabled={page === 0}
        className={buttonStyle}
      >
        ←
      </button>
      <span className="text-sm text-[var(--color-muted)]">
        {t('page')} {totalPages ? page + 1 : 0} {t('pageOf')} {totalPages}{' '}
        {t('pages')}
      </span>
      <button
        type="button"
        aria-label={nextLabel}
        onClick={() => setPage(page + 1)}
        disabled={page >= totalPages - 1}
        className={buttonStyle}
      >
        →
      </button>
    </div>
  );
}
