import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Activity } from '../types';
import { useLocale } from '../hooks/useLocale';
import { useTheme } from '../hooks/useTheme';
import {
  FilterButton,
  LogHeader,
  LogPagination,
  useLogPagination,
} from './LogControls';
import results from '../static/race-results.json';
import './RaceResults.css';

type Race = (typeof results)[number];
type Sort = 'latest' | 'earliest' | 'fastest' | 'slowest';
type RaceFilter = 'year' | 'province' | 'grade' | 'event';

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
const years = [...new Set(results.map(raceYear))]
  .sort((a, b) => b - a)
  .map(String);
const raceProvince = (race: Race) =>
  race.details.find(([key]) => key === '省份')?.[1]?.trim() ?? '';
const provinceNames = new Map([
  ['江苏', 'Jiangsu'],
  ['浙江', 'Zhejiang'],
  ['上海', 'Shanghai'],
  ['广西', 'Guangxi'],
  ['安徽', 'Anhui'],
  ['湖北', 'Hubei'],
  ['河北', 'Hebei'],
  ['吉林', 'Jilin'],
  ['江西', 'Jiangxi'],
  ['黑龙江', 'Heilongjiang'],
  ['湖南', 'Hunan'],
  ['重庆', 'Chongqing'],
  ['辽宁', 'Liaoning'],
  ['陕西', 'Shaanxi'],
  ['广东', 'Guangdong'],
]);
const provinceCounts = new Map<string, number>();
for (const race of results) {
  const province = raceProvince(race);
  if (province)
    provinceCounts.set(province, (provinceCounts.get(province) ?? 0) + 1);
}
const provinces = [...provinceCounts]
  .sort(
    ([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'zh-CN')
  )
  .map(([province]) => province);
const eventOrder = ['10公里', '半程', '全程'];
// Personal bests use the full history, independent of filters and pagination.
const bestByEvent = new Map<string, number>();
for (const { event, netSeconds } of results) {
  bestByEvent.set(
    event,
    Math.min(bestByEvent.get(event) ?? Infinity, netSeconds)
  );
}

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

function PersonalBestBadge({ zh }: { zh: boolean }) {
  const { dark } = useTheme();
  return (
    <svg
      className="race-pb"
      viewBox="0 0 43 20"
      width="43"
      height="20"
      role="img"
      aria-label={zh ? '个人最好成绩' : 'Personal best'}
    >
      <rect
        x=".5"
        y="1"
        width="42"
        height="18"
        rx="5"
        fill={dark ? '#c6fa35' : '#063e62'}
      />
      <path
        fill={dark ? '#10547d' : '#ffcc3d'}
        d="M5.5 1H20l-6.2 18H5.5a5 5 0 0 1-5-5V6a5 5 0 0 1 5-5Z"
      />
      <path
        fill={dark ? '#c7fc35' : '#072e47'}
        transform="translate(4.3,3) scale(0.875)"
        d="M6.4 0H12L6.7 6.4H12L1.4 16l3.22-7.3H0Z"
      />
      <g
        transform="translate(20.8,4.95) scale(1.01) skewX(-6)"
        fill={dark ? '#092e44' : '#fff'}
        fillRule="evenodd"
      >
        <path d="M0 10V0H4.7C7.28 0 8.55 1.31 8.55 3.47S7.06 7.08 4.59 7.08H2.84V10ZM2.84 4.82H4.37Q5.74 4.82 5.74 3.54T4.37 2.26H2.84Z" />
        <path d="M9.7 0H14.97Q18.12 0 18.12 2.61Q18.12 4.18 16.63 4.81Q18.56 5.32 18.56 7.18Q18.56 10 15 10H9.7ZM12.46 2.14V3.96H14.36Q15.38 3.96 15.38 3.02Q15.38 2.14 14.32 2.14ZM12.46 5.9V7.86H14.63Q15.73 7.86 15.73 6.86Q15.73 5.9 14.58 5.9Z" />
      </g>
    </svg>
  );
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
  const [filters, setFilters] = useState<Record<RaceFilter, string[]>>({
    year: [],
    province: [],
    grade: [],
    event: [],
  });
  const eventLabel = (value: string) =>
    zh ? value : (eventNames.get(value) ?? value);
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
  const activitiesById = useMemo(
    () => new Map(activities.map((activity) => [activity.run_id, activity])),
    [activities]
  );
  const filtered = useMemo(() => {
    const { year, province, grade, event } = filters;
    const levels = new Set(
      grades
        .filter((item) => grade.includes(item.name))
        .flatMap((item) => item.levels)
    );
    return results
      .filter(
        (race) =>
          (!year.length || year.includes(String(raceYear(race)))) &&
          (!province.length || province.includes(raceProvince(race))) &&
          (!event.length || event.includes(race.event)) &&
          (!grade.length || raceLevels(race).some((level) => levels.has(level)))
      )
      .sort((a, b) => {
        if (sort === 'earliest') return a.date.localeCompare(b.date);
        const latestFirst = b.date.localeCompare(a.date);
        if (sort === 'fastest')
          return a.netSeconds - b.netSeconds || latestFirst;
        if (sort === 'slowest')
          return b.netSeconds - a.netSeconds || latestFirst;
        return latestFirst;
      });
  }, [filters, sort]);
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

  function filterRow(
    field: RaceFilter,
    label: string,
    options: string[],
    format: (value: string) => string = (value) => value
  ) {
    const selected = filters[field];
    function change(values: string[]) {
      setFilters({ ...filters, [field]: values });
      setPage(0);
    }
    return (
      <div
        role="group"
        aria-label={label}
        className={`flex flex-wrap items-center gap-2 ${field === 'event' ? '' : 'mb-3'} ${field === 'province' ? 'gap-x-1.5' : ''}`}
      >
        <FilterButton active={!selected.length} onClick={() => change([])}>
          {t('all')}
        </FilterButton>
        {options.map((value) => {
          const active = selected.includes(value);
          return (
            <FilterButton
              key={value}
              active={active}
              onClick={() =>
                change(
                  active
                    ? selected.filter((v) => v !== value)
                    : [...selected, value]
                )
              }
            >
              {format(value)}
            </FilterButton>
          );
        })}
      </div>
    );
  }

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
    const id = `race-${race.run_id}-${field}${field === 'level' ? '-' + value : ''}`;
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
        {field === 'net' && race.netSeconds === bestByEvent.get(race.event) && (
          <PersonalBestBadge zh={zh} />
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
      {filterRow('year', zh ? '赛事年份' : 'Race year', years)}
      {filterRow(
        'province',
        zh ? '省份筛选' : 'Province filter',
        provinces,
        (value) => (zh ? value : (provinceNames.get(value) ?? value))
      )}
      {filterRow(
        'grade',
        zh ? '级别筛选' : 'Grade filter',
        grades.map((item) => item.name),
        (value) =>
          zh ? value : (grades.find((item) => item.name === value)?.en ?? value)
      )}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {filterRow(
          'event',
          zh ? '项目筛选' : 'Event filter',
          events,
          eventLabel
        )}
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
                  const activity = activitiesById.get(race.run_id);
                  const selected =
                    activity !== undefined &&
                    selectedActivity?.run_id === activity.run_id;
                  return (
                    <tr
                      key={race.run_id}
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
            {viewer.field === 'name' &&
              activitiesById.has(viewer.race.run_id) && (
                <button
                  type="button"
                  className="mt-4 w-full rounded-full bg-[var(--color-accent)] px-4 py-2 font-medium text-[var(--color-on-accent)]"
                  onClick={() => {
                    const activity = activitiesById.get(viewer.race.run_id);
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
