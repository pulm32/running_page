import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity } from '../types';
import { useLocale } from '../hooks/useLocale';
import {
  FilterButton,
  LogHeader,
  LogPagination,
  YearFilter,
} from './LogControls';
import results from '../static/race-results.json';
import './RaceResults.css';

type Race = (typeof results)[number];
type Sort = 'latest' | 'earliest' | 'fastest' | 'slowest';
type Field = 'name' | 'net' | 'rank' | 'level';

interface RaceResultsProps {
  activities: Activity[];
  selectedActivity: Activity | null;
  onSelectActivity: (activity: Activity) => void;
}

const PAGE_SIZE = 10;
const raceYear = (race: Race) => Number(race.date.slice(0, 4));
const years = [...new Set(results.map(raceYear))].sort((a, b) => b - a);
const eventOrder = ['10公里', '半程', '全程'];
const events = [...new Set(results.map((race) => race.event))].sort(
  (a, b) => eventOrder.indexOf(a) - eventOrder.indexOf(b)
);

const levelIcons = new Map([
  ['A', 'caa'],
  ['A1', 'caa'],
  ['A2', 'caa'],
  ['B', 'china-marathon'],
  ['金牌', 'caa-gold'],
  ['银牌', 'caa-silver'],
  ['铜牌', 'caa-bronze'],
  ['AIMS', 'aims'],
  ['WA', 'wa'],
]);
const iaafLabels = new Map([
  ['金标', 'iaaf-gold'],
  ['银标', 'iaaf-silver'],
  ['铜标', 'iaaf-bronze'],
]);
const waLabels = new Map([
  ['精英标', 'wa-elite'],
  ['标牌', 'wa-label'],
  ['金标', 'wa-gold'],
  ['白金标', 'wa-platinum'],
]);

function getLevelIcon(level: string, year: number) {
  const labels = year < 2020 ? iaafLabels : waLabels;
  return levelIcons.get(level) ?? labels.get(level);
}

function LevelIcon({ level, icon }: { level: string; icon: string }) {
  return (
    <img
      className="race-level-icon"
      data-icon={icon}
      src={`${import.meta.env.BASE_URL}race-results/levels/${icon}.webp`}
      alt={level}
    />
  );
}

function activityKey(name: string) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function RaceImage({ file, label }: { file: string; label: string }) {
  return (
    <figure className="race-results-photo">
      <img
        src={`${import.meta.env.BASE_URL}race-results/${file}`}
        alt={label}
        decoding="async"
      />
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function ResultDetails({
  field,
  race,
  zh,
}: {
  field: Field;
  race: Race;
  zh: boolean;
}) {
  if (field === 'rank') {
    return (
      <div className="race-results-awards">
        <RaceImage
          file={race.images.certificate}
          label={zh ? '证书' : 'Certificate'}
        />
        <RaceImage file={race.images.medal} label={zh ? '奖牌' : 'Medal'} />
      </div>
    );
  }
  const fields = field === 'net' ? race.splits : race.details;
  return (
    <>
      <p className="race-results-popup-heading">
        {field === 'net' ? (zh ? '分段计时' : 'Splits') : race.name}
      </p>
      {fields.length ? (
        <dl className="race-results-details">
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{zh ? '暂无分段数据' : 'No splits available'}</p>
      )}
      {field === 'name' && (
        <RaceImage
          file={race.images.photo}
          label={zh ? '定妆照' : 'Race photo'}
        />
      )}
    </>
  );
}

interface Detail {
  id: string;
  anchor: HTMLButtonElement;
  field: Field;
  race: Race;
  value: string;
  icon?: string;
}

export function RaceResults({
  activities,
  selectedActivity,
  onSelectActivity,
}: RaceResultsProps) {
  const { locale, t } = useLocale();
  const zh = locale === 'zh';
  const [year, setYear] = useState<number | null>(null);
  const [event, setEvent] = useState('');
  const [sort, setSort] = useState<Sort>('latest');
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const matching = useMemo(() => {
    const byName = new Map<string, Activity[]>();
    for (const activity of activities) {
      if (activity.type !== 'Run') continue;
      const key = activityKey(activity.name);
      const sameName = byName.get(key) ?? [];
      sameName.push(activity);
      byName.set(key, sameName);
    }
    return new Map(
      results.map((race) => {
        const key = activityKey(race.date.slice(0, 4) + race.name);
        const candidates = byName.get(key) ?? [];
        const sameDay = candidates.filter((a) =>
          a.start_date_local.startsWith(race.date)
        );
        const selected = sameDay.length
          ? sameDay.reduce((longest, a) =>
              a.distance > longest.distance ? a : longest
            )
          : candidates.length === 1
            ? candidates[0]
            : undefined;
        return [race, selected];
      })
    );
  }, [activities]);
  const filtered = useMemo(
    () =>
      results
        .filter(
          (race) =>
            (year === null || raceYear(race) === year) &&
            (!event || race.event === event)
        )
        .sort((a, b) => {
          if (sort === 'earliest') return a.date.localeCompare(b.date);
          const latestFirst = b.date.localeCompare(a.date);
          if (sort === 'fastest')
            return a.netSeconds - b.netSeconds || latestFirst;
          if (sort === 'slowest')
            return b.netSeconds - a.netSeconds || latestFirst;
          return latestFirst;
        }),
    [year, event, sort]
  );
  const pageCount = Math.ceil(filtered.length / PAGE_SIZE);
  const byDate = sort === 'latest' || sort === 'earliest';
  const nextDateSort = sort === 'latest' ? 'earliest' : 'latest';
  const nextTimeSort = sort === 'fastest' ? 'slowest' : 'fastest';
  const sortTitles = {
    latest: zh ? '按日期从新到旧排序' : 'Sort newest first',
    earliest: zh ? '按日期从旧到新排序' : 'Sort oldest first',
    fastest: zh ? '按净计时从快到慢排序' : 'Sort fastest first',
    slowest: zh ? '按净计时从慢到快排序' : 'Sort slowest first',
  };
  const visible = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  function cancelDismiss() {
    if (dismissTimerRef.current !== null) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = null;
  }

  function closeSoon() {
    cancelDismiss();
    dismissTimerRef.current = setTimeout(() => setDetail(null), 150);
  }

  useEffect(() => {
    if (!detail) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDetail(null);
    };
    const closeOutside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !detail.anchor.contains(event.target) &&
        !popupRef.current?.contains(event.target)
      ) {
        setDetail(null);
      }
    };
    const closeOnScroll = (event: Event) => {
      if (
        !(event.target instanceof Node) ||
        !popupRef.current?.contains(event.target)
      ) {
        setDetail(null);
      }
    };
    const closeOnResize = () => setDetail(null);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('pointerdown', closeOutside);
    window.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('resize', closeOnResize);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('pointerdown', closeOutside);
      window.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('resize', closeOnResize);
      cancelDismiss();
    };
  }, [detail]);

  function fieldButton(
    race: Race,
    field: Field,
    value: string,
    activity?: Activity
  ) {
    const id = `race-${race.date}-${field}${field === 'level' ? '-' + value : ''}`;
    const icon =
      field === 'level' ? getLevelIcon(value, raceYear(race)) : undefined;
    if (field === 'level' && !icon) return <span key={id}>{value}</span>;
    const show = (anchor: HTMLButtonElement) => {
      cancelDismiss();
      setDetail({ id, anchor, field, race, value, icon });
    };
    return (
      <button
        key={id}
        type="button"
        className={`race-results-field race-results-field-${field}`}
        aria-expanded={detail?.id === id}
        aria-controls={detail?.id === id ? id : undefined}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={closeSoon}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={closeSoon}
        onClick={(e) => {
          e.stopPropagation();
          if (field === 'name' && activity) onSelectActivity(activity);
          else show(e.currentTarget);
        }}
      >
        {icon ? <LevelIcon level={value} icon={icon} /> : value}
      </button>
    );
  }

  const anchor = detail?.anchor.getBoundingClientRect();
  const panelWidth = Math.min(
    detail?.field === 'level' ? 96 : detail?.field === 'net' ? 220 : 440,
    window.innerWidth - 24
  );
  const offset =
    detail?.field === 'level' && anchor ? (anchor.width - panelWidth) / 2 : 0;
  const above = anchor
    ? anchor.top > window.innerHeight - anchor.bottom
    : false;
  const available = anchor
    ? (above ? anchor.top : window.innerHeight - anchor.bottom) - 16
    : 0;

  return (
    <section
      className="race-results @container rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-4 sm:p-6"
      aria-labelledby="race-results-heading"
    >
      <LogHeader
        id="race-results-heading"
        title={zh ? '赛事成绩' : 'Race results'}
        page={page}
        pageSize={PAGE_SIZE}
        total={filtered.length}
      />
      <YearFilter
        label={zh ? '赛事年份' : 'Race year'}
        years={years}
        year={year}
        onChange={(value) => {
          setYear(value);
          setPage(0);
        }}
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label={zh ? '项目筛选' : 'Event filter'}
          className="flex flex-wrap items-center gap-2"
        >
          {['', ...events].map((value) => (
            <FilterButton
              key={value}
              active={event === value}
              onClick={() => {
                setEvent(value);
                setPage(0);
              }}
            >
              {value || t('all')}
            </FilterButton>
          ))}
        </div>
        <div
          role="group"
          aria-label={zh ? '排序' : 'Sort'}
          className="flex items-center gap-2"
        >
          <FilterButton
            active={byDate}
            title={sortTitles[nextDateSort]}
            onClick={() => {
              setSort(nextDateSort);
              setPage(0);
            }}
          >
            {zh ? '日期' : 'Date'}{' '}
            <span aria-hidden="true">
              {byDate ? (sort === 'latest' ? '↓' : '↑') : '↕'}
            </span>
          </FilterButton>
          <FilterButton
            active={!byDate}
            title={sortTitles[nextTimeSort]}
            onClick={() => {
              setSort(nextTimeSort);
              setPage(0);
            }}
          >
            {zh ? '净计时' : 'Net time'}{' '}
            <span aria-hidden="true">
              {byDate ? '↕' : sort === 'fastest' ? '↑' : '↓'}
            </span>
          </FilterButton>
        </div>
      </div>
      {!visible.length ? (
        <p className="py-10 text-center text-sm text-[var(--color-muted)]">
          {zh ? '没有符合筛选条件的赛事' : 'No races match these filters'}
        </p>
      ) : (
        <>
          <p className="table-scroll-hint mb-2 text-xs text-[var(--color-muted)]">
            {zh
              ? '左右滑动查看更多数据，点击记录查看路线'
              : 'Swipe for more details; select a race to view its route'}
          </p>
          <div
            className="race-results-scroll overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label={zh ? '赛事成绩列表' : 'Race results table'}
          >
            <table
              aria-labelledby="race-results-heading"
              className="w-full min-w-[760px] text-sm"
            >
              <thead>
                <tr className="border-b border-[var(--color-border)] text-left text-[var(--color-muted)]">
                  {(zh
                    ? [
                        '日期',
                        '赛事名称',
                        '级别',
                        '项目',
                        '参赛号',
                        '净计时',
                        '枪声成绩',
                        '排名',
                      ]
                    : [
                        'Date',
                        'Race',
                        'Grade',
                        'Event',
                        'Bib',
                        'Net time',
                        'Gun time',
                        'Rank',
                      ]
                  ).map((label) => (
                    <th
                      scope="col"
                      key={label}
                      className="pb-3 font-medium whitespace-nowrap"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map((race) => {
                  const activity = matching.get(race);
                  const selected =
                    activity !== undefined &&
                    selectedActivity?.run_id === activity.run_id;
                  return (
                    <tr
                      key={race.date + race.name}
                      data-linked={!!activity}
                      data-selected={selected}
                      aria-selected={selected}
                      className={`border-b border-[var(--color-border)]/30 transition-colors ${activity ? 'cursor-pointer' : ''} ${
                        selected
                          ? 'border-l-2 border-l-[var(--color-accent)] bg-[var(--color-accent)]/10'
                          : 'hover:bg-[var(--color-bg)]'
                      }`}
                      onClick={
                        activity ? () => onSelectActivity(activity) : undefined
                      }
                    >
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        <time dateTime={race.date}>{race.date}</time>
                      </td>
                      <th
                        scope="row"
                        className="w-[27%] py-1.5 text-left font-normal"
                      >
                        {fieldButton(race, 'name', race.name, activity)}
                      </th>
                      <td className="py-1.5 text-[var(--color-muted)]">
                        <div className="flex items-center gap-0.5">
                          {race.level
                            ? race.level
                                .split(/[,，、]/)
                                .map((level) =>
                                  fieldButton(race, 'level', level.trim())
                                )
                            : '—'}
                        </div>
                      </td>
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        {race.event}
                      </td>
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        {race.bib || '—'}
                      </td>
                      <td className="py-1.5 font-mono font-medium whitespace-nowrap">
                        {fieldButton(race, 'net', race.net)}
                      </td>
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        {race.gun || '—'}
                      </td>
                      <td className="py-1.5 whitespace-nowrap text-[var(--color-muted)]">
                        {fieldButton(race, 'rank', race.rank || '—')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <LogPagination
        page={page}
        totalPages={pageCount}
        setPage={setPage}
        previousLabel={zh ? '上一页赛事' : 'Previous races page'}
        nextLabel={zh ? '下一页赛事' : 'Next races page'}
      />
      {detail &&
        anchor &&
        createPortal(
          <div
            ref={popupRef}
            id={detail.id}
            className="race-results-popup"
            role={detail.field === 'level' ? 'tooltip' : undefined}
            style={{
              width: panelWidth,
              left: Math.max(
                12,
                Math.min(
                  anchor.left + offset,
                  window.innerWidth - panelWidth - 12
                )
              ),
              top: above ? undefined : anchor.bottom + 4,
              bottom: above ? window.innerHeight - anchor.top + 4 : undefined,
              maxHeight: available,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={cancelDismiss}
            onMouseLeave={closeSoon}
          >
            {detail.icon ? (
              <figure className="race-level-preview">
                <LevelIcon level={detail.value} icon={detail.icon} />
                <figcaption>{detail.value}</figcaption>
              </figure>
            ) : (
              <ResultDetails race={detail.race} field={detail.field} zh={zh} />
            )}
          </div>,
          document.body
        )}
    </section>
  );
}
