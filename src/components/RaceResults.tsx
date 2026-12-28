import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity } from '../types';
import { useLocale } from '../hooks/useLocale';
import {
  FilterButton,
  LogHeader,
  LogPagination,
  useLogPagination,
  YearFilter,
} from './LogControls';
import results from '../static/race-results.json';
import './RaceResults.css';

type Race = (typeof results)[number];
type Sort = 'latest' | 'earliest' | 'fastest' | 'slowest';

const mediaFields = ['certificate', 'medal', 'photo'] as const;
type MediaField = (typeof mediaFields)[number];
type Field = 'name' | 'net' | 'level' | MediaField;

const mediaIcons = {
  certificate:
    'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10L13 3Zm0 0v7h7M8 13h8m-8 4h5',
  medal:
    'M8.5 10.3 3.5 3H9l3 4.5L15 3h5.5l-5 7.3M12 7.5l-1.3 2M18 15.5a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM12 13.4v4.2m-1.4-3.2 1.4-1',
  photo:
    'M8.5 3c0 5 7 5 7 0l3.2 1c-.7 3.7-.2 6 2.3 7.5L19 21H5l-2-9.5C5.5 10 6 7.7 5.3 4l3.2-1ZM8.5 12h7v5h-7z',
};

function isMediaField(field: Field): field is MediaField {
  return field in mediaIcons;
}

interface RaceResultsProps {
  activities: Activity[];
  selectedActivity: Activity | null;
  onSelectActivity: (activity: Activity) => void;
}

const raceYear = (race: Race) => Number(race.date.slice(0, 4));
const years = [...new Set(results.map(raceYear))].sort((a, b) => b - a);
const eventOrder = ['10公里', '半程', '全程'];
const events = [...new Set(results.map((race) => race.event))].sort(
  (a, b) => eventOrder.indexOf(a) - eventOrder.indexOf(b)
);

const eventNames = new Map([
  ['10公里', '10km'],
  ['半程', 'Half'],
  ['全程', 'Marathon'],
]);
const splitNames = new Map([
  ['半程', '21.0975km'],
  ['全程', '42.195km'],
]);
const internationalLabels = [
  '白金标',
  '金标',
  '精英标',
  '银标',
  '标牌',
  '铜标',
];
const grades = [
  { name: 'A', en: 'A', levels: ['A', 'A1', 'A2'] },
  { name: 'B', en: 'B', levels: ['B'] },
  { name: 'AIMS', en: 'AIMS', levels: ['AIMS'] },
  { name: '白金标', en: 'Platinum', levels: ['白金标'] },
  { name: '金标', en: 'Gold', levels: ['金标'] },
  { name: '精英标', en: 'Elite', levels: ['精英标', '银标'] },
  { name: '标牌', en: 'Label', levels: ['标牌', '铜标'] },
  { name: 'WA', en: 'WA', levels: ['WA', ...internationalLabels] },
];
function raceLevels(race: Race) {
  return race.level
    .split(/[,，、]/)
    .map((level) => level.trim())
    .filter(Boolean);
}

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

function RaceMedia({
  race,
  field,
  zh,
}: {
  race: Race;
  field: MediaField;
  zh: boolean;
}) {
  const label = {
    certificate: zh ? '证书' : 'Certificate',
    medal: zh ? '奖牌' : 'Medal',
    photo: zh ? '定妆照' : 'Race photo',
  }[field];
  const shoes =
    field === 'photo' && race.details.find(([key]) => key === '跑鞋')?.[1];
  return (
    <figure className="race-results-photo">
      <img
        src={`${import.meta.env.BASE_URL}race-results/${race.images[field]}`}
        alt={label}
        decoding="async"
      />
      <figcaption>
        {label}
        {shoes && (
          <div className="race-results-shoes">
            <span>{zh ? '跑鞋' : 'Shoes'}</span> {shoes}
          </div>
        )}
      </figcaption>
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
  if (isMediaField(field)) {
    return <RaceMedia race={race} field={field} zh={zh} />;
  }
  const fields =
    field === 'net'
      ? race.splits
      : race.details.filter(([key]) => key !== '跑鞋');
  return (
    <>
      {field === 'net' && (
        <p className="race-results-popup-heading">
          {zh ? '分段计时' : 'Splits'}
        </p>
      )}
      {fields.length ? (
        <dl className="race-results-details">
          {fields.map(([label, value]) => (
            <div
              key={label}
              className={
                label === '主办单位' || label === '组织／推广／运营／执行'
                  ? 'race-organization'
                  : undefined
              }
            >
              <dt>
                {!zh && field === 'net'
                  ? (splitNames.get(label) ?? label)
                  : label}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>{zh ? '暂无分段数据' : 'No splits available'}</p>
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
  const [grade, setGrade] = useState<(typeof grades)[number] | null>(null);
  const eventLabel = (value: string) =>
    zh ? value : (eventNames.get(value) ?? value);
  const [event, setEvent] = useState('');
  const [sort, setSort] = useState<Sort>('latest');
  const { page, setPage, pageSize, changePageSize } = useLogPagination('races');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [viewer, setViewer] = useState<{
    race: Race;
    field: MediaField | 'name';
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const mediaLabels = {
    certificate: zh ? '证书' : 'Certificate',
    medal: zh ? '奖牌' : 'Medal',
    photo: zh ? '定妆照及跑鞋' : 'Race photo and shoes',
  };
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
            (!event || race.event === event) &&
            (!grade ||
              raceLevels(race).some((level) => grade.levels.includes(level)))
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
    [year, event, grade, sort]
  );
  const pageCount = Math.ceil(filtered.length / pageSize);
  const byDate = sort === 'latest' || sort === 'earliest';
  const nextDateSort = sort === 'latest' ? 'earliest' : 'latest';
  const nextTimeSort = sort === 'fastest' ? 'slowest' : 'fastest';
  const sortTitles = {
    latest: zh ? '按日期从新到旧排序' : 'Sort newest first',
    earliest: zh ? '按日期从旧到新排序' : 'Sort oldest first',
    fastest: zh ? '按净计时从快到慢排序' : 'Sort fastest first',
    slowest: zh ? '按净计时从慢到快排序' : 'Sort slowest first',
  };
  const visible = filtered.slice(page * pageSize, (page + 1) * pageSize);

  function cancelDismiss() {
    if (dismissTimerRef.current !== null) clearTimeout(dismissTimerRef.current);
    dismissTimerRef.current = null;
  }

  function closeSoon() {
    cancelDismiss();
    dismissTimerRef.current = setTimeout(() => setDetail(null), 150);
  }

  useEffect(() => {
    if (viewer) dialogRef.current?.showModal();
  }, [viewer]);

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
      if (dialogRef.current?.open) return;
      cancelDismiss();
      setDetail({ id, anchor, field, race, value, icon });
    };
    return (
      <button
        key={id}
        type="button"
        className={`race-results-field race-results-field-${field}`}
        aria-label={isMediaField(field) ? value : undefined}
        aria-haspopup={isMediaField(field) ? 'dialog' : undefined}
        aria-expanded={detail?.id === id}
        aria-controls={detail?.id === id ? id : undefined}
        onMouseEnter={(e) => show(e.currentTarget)}
        onMouseLeave={closeSoon}
        onFocus={(e) => show(e.currentTarget)}
        onBlur={closeSoon}
        onClick={(e) => {
          e.stopPropagation();
          if (
            isMediaField(field) ||
            (field === 'name' &&
              window.matchMedia('(max-width: 1023px), (pointer: coarse)')
                .matches)
          ) {
            cancelDismiss();
            setDetail(null);
            setViewer({ race, field });
          } else if (field === 'name' && activity) onSelectActivity(activity);
          else show(e.currentTarget);
        }}
      >
        {isMediaField(field) ? (
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={mediaIcons[field]} />
          </svg>
        ) : icon ? (
          <LevelIcon level={value} icon={icon} />
        ) : (
          value
        )}
      </button>
    );
  }

  const mediaPreview = detail && isMediaField(detail.field);
  const anchor = (
    mediaPreview ? detail.anchor.parentElement : detail?.anchor
  )?.getBoundingClientRect();
  const previewWidth =
    detail?.field === 'level' ? 96 : detail?.field === 'net' ? 220 : 440;
  const panelWidth = Math.min(
    mediaPreview ? 300 : previewWidth,
    window.innerWidth - 24
  );
  const offset =
    (mediaPreview || detail?.field === 'level') && anchor
      ? (anchor.width - panelWidth) * (mediaPreview ? 1 : 0.5)
      : 0;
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
        title={zh ? '参赛成绩' : 'Race results'}
        page={page}
        pageSize={pageSize}
        onPageSizeChange={changePageSize}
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
      <div
        role="group"
        aria-label={zh ? '级别筛选' : 'Grade filter'}
        className="mb-3 flex flex-wrap items-center gap-2"
      >
        {[null, ...grades].map((item) => (
          <FilterButton
            key={item?.name ?? 'all'}
            active={grade === item}
            onClick={() => {
              setGrade(item);
              setPage(0);
            }}
          >
            {item ? (zh ? item.name : item.en) : t('all')}
          </FilterButton>
        ))}
      </div>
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
              {eventLabel(value) || t('all')}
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
              ? '左右滑动查看更多数据，点赛事名称看详情，点日期看路线'
              : 'Swipe for more. Tap a race for details or its date for the route.'}
          </p>
          <div
            className="race-results-scroll overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-label={zh ? '参赛成绩列表' : 'Race results table'}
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
                        '项目',
                        '参赛号',
                        '净计时',
                        '枪声成绩',
                        '排名',
                      ]
                    : [
                        'Date',
                        'Race',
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
                  <th
                    scope="col"
                    className="w-px pb-3 text-center font-medium whitespace-nowrap"
                  >
                    {zh ? '完赛纪念' : 'Race gallery'}
                  </th>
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
                        className="w-[35%] py-1.5 text-left font-normal"
                      >
                        <div className="flex items-center whitespace-nowrap">
                          {fieldButton(race, 'name', race.name, activity)}
                          {race.level && (
                            <span className="ml-1 flex items-center text-[var(--color-muted)]">
                              {raceLevels(race).map((level) =>
                                fieldButton(race, 'level', level)
                              )}
                            </span>
                          )}
                        </div>
                      </th>
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        {eventLabel(race.event)}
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
                      <td className="py-3 whitespace-nowrap text-[var(--color-muted)]">
                        {race.rank || '—'}
                      </td>
                      <td className="py-1.5">
                        <div className="race-media-actions">
                          {mediaFields.map((field) =>
                            fieldButton(race, field, mediaLabels[field])
                          )}
                        </div>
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
            role={
              mediaPreview || detail.field === 'level' ? 'tooltip' : undefined
            }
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
              <>
                {detail.field === 'name' && (
                  <p className="race-results-popup-heading">
                    {detail.race.name}
                  </p>
                )}
                <ResultDetails
                  race={detail.race}
                  field={detail.field}
                  zh={zh}
                />
              </>
            )}
          </div>,
          document.body
        )}
      <dialog
        ref={dialogRef}
        className="race-media-viewer"
        aria-labelledby="race-media-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => {
          setViewer(null);
          setDetail(null);
        }}
      >
        {viewer && (
          <div className="race-media-content">
            <div className="mb-3 flex items-center justify-between gap-4">
              <h3 id="race-media-title" className="text-sm font-medium">
                {raceYear(viewer.race)} {viewer.race.name}
              </h3>
              <button
                type="button"
                aria-label={zh ? '关闭' : 'Close'}
                onClick={() => dialogRef.current?.close()}
                className="rounded-full text-xl text-[var(--color-muted)] hover:bg-[var(--color-border)]"
              >
                ×
              </button>
            </div>
            <ResultDetails race={viewer.race} field={viewer.field} zh={zh} />
            {viewer.field === 'name' && matching.get(viewer.race) && (
              <button
                type="button"
                className="mt-4 w-full rounded-full bg-[var(--color-accent)] px-4 py-2 font-medium text-[var(--color-on-accent)]"
                onClick={() => {
                  const activity = matching.get(viewer.race);
                  dialogRef.current?.close();
                  if (activity) onSelectActivity(activity);
                }}
              >
                {zh ? '查看路线' : 'View route'}
              </button>
            )}
          </div>
        )}
      </dialog>
    </section>
  );
}
