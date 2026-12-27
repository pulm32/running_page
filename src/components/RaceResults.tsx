import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Activity } from '../types';
import { useLocale } from '../hooks/useLocale';
import results from '../static/race-results.json';
import './RaceResults.css';

type Race = (typeof results)[number];
type Sort = 'latest' | 'earliest' | 'fastest' | 'slowest';
type Field = 'name' | 'net' | 'rank';

interface RaceResultsProps {
  activities: Activity[];
  selectedActivity: Activity | null;
  onSelectActivity: (activity: Activity) => void;
}

const PAGE_SIZE = 10;
const eventOrder = ['10公里', '半程', '全程'];
const events = [...new Set(results.map((race) => race.event))].sort(
  (a, b) => eventOrder.indexOf(a) - eventOrder.indexOf(b)
);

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
}

export function RaceResults({
  activities,
  selectedActivity,
  onSelectActivity,
}: RaceResultsProps) {
  const { locale } = useLocale();
  const zh = locale === 'zh';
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
        .filter((race) => !event || race.event === event)
        .sort((a, b) => {
          if (sort === 'earliest') return a.date.localeCompare(b.date);
          const latestFirst = b.date.localeCompare(a.date);
          if (sort === 'fastest')
            return a.netSeconds - b.netSeconds || latestFirst;
          if (sort === 'slowest')
            return b.netSeconds - a.netSeconds || latestFirst;
          return latestFirst;
        }),
    [event, sort]
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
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
    value: ReactNode,
    activity?: Activity
  ) {
    const id = `race-${race.date}-${field}`;
    const show = (anchor: HTMLButtonElement) => {
      cancelDismiss();
      setDetail({ id, anchor, field, race });
    };
    return (
      <button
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
        {value}
      </button>
    );
  }

  const anchor = detail?.anchor.getBoundingClientRect();
  const panelWidth = Math.min(
    detail?.field === 'net' ? 220 : 440,
    window.innerWidth - 24
  );
  const above = anchor
    ? anchor.top > window.innerHeight - anchor.bottom
    : false;
  const available = anchor
    ? (above ? anchor.top : window.innerHeight - anchor.bottom) - 16
    : 0;

  return (
    <section className="race-results" aria-labelledby="race-results-heading">
      <header className="race-results-header">
        <h2 id="race-results-heading">{zh ? '赛事成绩' : 'Race results'}</h2>
        <div className="race-results-controls">
          <label>
            <span>{zh ? '项目' : 'Event'}</span>
            <select
              aria-label={zh ? '项目' : 'Event'}
              value={event}
              onChange={(e) => {
                setEvent(e.target.value);
                setPage(0);
              }}
            >
              <option value="">{zh ? '全部项目' : 'All events'}</option>
              {events.map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{zh ? '排序' : 'Sort'}</span>
            <select
              aria-label={zh ? '排序' : 'Sort'}
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as Sort);
                setPage(0);
              }}
            >
              <option value="latest">
                {zh ? '日期从新到旧' : 'Newest first'}
              </option>
              <option value="earliest">
                {zh ? '日期从旧到新' : 'Oldest first'}
              </option>
              <option value="fastest">
                {zh ? '净成绩从快到慢' : 'Fastest net time'}
              </option>
              <option value="slowest">
                {zh ? '净成绩从慢到快' : 'Slowest net time'}
              </option>
            </select>
          </label>
        </div>
      </header>
      <div
        className="race-results-scroll"
        tabIndex={0}
        role="region"
        aria-label={zh ? '赛事成绩列表' : 'Race results table'}
      >
        <table aria-labelledby="race-results-heading">
          <thead>
            <tr>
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
                <th scope="col" key={label}>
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
                  onClick={
                    activity ? () => onSelectActivity(activity) : undefined
                  }
                >
                  <td className="race-results-number">
                    <time dateTime={race.date}>{race.date}</time>
                  </td>
                  <th scope="row">
                    {fieldButton(race, 'name', race.name, activity)}
                  </th>
                  <td>{race.level || '—'}</td>
                  <td className="race-results-nowrap">{race.event}</td>
                  <td className="race-results-number">{race.bib || '—'}</td>
                  <td className="race-results-number">
                    {fieldButton(race, 'net', race.net)}
                  </td>
                  <td className="race-results-number">{race.gun || '—'}</td>
                  <td className="race-results-number">
                    {fieldButton(race, 'rank', race.rank || '—')}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <footer className="race-results-pagination">
        <span role="status">
          {zh
            ? `共 ${filtered.length} 场 · 第 ${page + 1} / ${pageCount} 页`
            : `${filtered.length} races · Page ${page + 1} of ${pageCount}`}
        </span>
        <div>
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage(page - 1)}
          >
            {zh ? '上一页' : 'Previous'}
          </button>
          <button
            type="button"
            disabled={page + 1 >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            {zh ? '下一页' : 'Next'}
          </button>
        </div>
      </footer>
      {detail &&
        anchor &&
        createPortal(
          <div
            ref={popupRef}
            id={detail.id}
            className="race-results-popup"
            style={{
              width: panelWidth,
              left: Math.max(
                12,
                Math.min(anchor.left, window.innerWidth - panelWidth - 12)
              ),
              top: above ? undefined : anchor.bottom + 4,
              bottom: above ? window.innerHeight - anchor.top + 4 : undefined,
              maxHeight: available,
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseEnter={cancelDismiss}
            onMouseLeave={closeSoon}
          >
            <ResultDetails race={detail.race} field={detail.field} zh={zh} />
          </div>,
          document.body
        )}
    </section>
  );
}
