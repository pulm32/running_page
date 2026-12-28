import { useId, useState, type ReactNode } from 'react';
import { useLocale } from '../hooks/useLocale';

const defaultPageSize = 10;
const pageSizes = [5, 10, 15, 20, 30, 50, 100];

function validPageSize(size: number) {
  return Number.isSafeInteger(size) && size > 0;
}

export function useLogPagination(log: 'activities' | 'races') {
  const key = `running-page.${log}.pageSize`;
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(key));
      return validPageSize(saved) ? saved : defaultPageSize;
    } catch {
      return defaultPageSize;
    }
  });

  function changePageSize(size: number) {
    if (!validPageSize(size) || size === pageSize) return;
    setPageSize(size);
    setPage(0);
    try {
      localStorage.setItem(key, String(size));
    } catch {
      // The setting still works when browser storage is unavailable.
    }
  }

  return { page, setPage, pageSize, changePageSize };
}

interface LogHeaderProps {
  id?: string;
  title: string;
  page: number;
  pageSize: number;
  onPageSizeChange: (size: number) => void;
  total: number;
}

export function LogHeader({
  id,
  title,
  page,
  pageSize,
  onPageSizeChange,
  total,
}: LogHeaderProps) {
  const { t, locale } = useLocale();
  const listId = useId();
  const zh = locale === 'zh';
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h2 id={id} className="text-lg font-bold">
        {title}
      </h2>
      <span
        role="status"
        className="ml-auto text-sm whitespace-nowrap text-[var(--color-muted)]"
      >
        {t('showing')} {total ? page * pageSize + 1 : 0}-
        {Math.min((page + 1) * pageSize, total)} {t('of')} {total}
      </span>
      <label className="flex items-center gap-1.5 text-xs whitespace-nowrap text-[var(--color-muted)] sm:ml-2">
        {zh ? '每页' : 'Rows per page'}
        <input
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          list={listId}
          aria-label={zh ? `${title}每页条数` : `${title} rows per page`}
          title={zh ? '选择或输入每页条数' : 'Choose or enter rows per page'}
          defaultValue={pageSize}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => onPageSizeChange(e.currentTarget.valueAsNumber)}
          onBlur={(e) => {
            e.currentTarget.value = String(pageSize);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          className="h-8 w-16 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] pl-2 text-sm font-medium text-[var(--color-text)] tabular-nums focus:outline-2 focus:outline-[var(--color-accent)]"
        />
        {zh && '条'}
        <datalist id={listId}>
          {pageSizes.map((size) => (
            <option key={size} value={size} />
          ))}
        </datalist>
      </label>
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
