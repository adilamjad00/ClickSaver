import { useState } from 'react';
import { ago, dayKey, duration, lastDays } from '../shared/stats';
import type { Day } from '../shared/stats';
import { plural } from '../ui/common';
import { usePage } from './page';

type Entry = Day & { key: string; time: number };
const dayLabel = (time: number, long = false) => new Date(time).toLocaleDateString([], long
  ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });

export function Saved() {
  const { data } = usePage();
  const [table, setTable] = useState(false);
  const now = Date.now();
  const days = lastDays(data.stats, 30, now);
  const month = lastDays(data.stats, 31, now).filter(({ key }) => key.startsWith(dayKey(now).slice(0, 7)));
  const total = (items: Day[]) => items.reduce((sum, item) => sum + item.savedMs, 0);
  const top = data.shortcuts.filter((item) => item.runs > 0).sort((a, b) => b.savedMs - a.savedMs || b.runs - a.runs).slice(0, 8);

  return (
    <>
      <h1>Time saved</h1>
      <p className="lead">Each finished run is compared with the time the same task took you by hand while ClickSaver was learning it.</p>
      <dl className="tiles">
        <div><dt>This month</dt><dd>{duration(total(month))}</dd></div>
        <div><dt>All time</dt><dd>{duration(data.stats.savedMs)}</dd></div>
        <div><dt>Runs finished</dt><dd>{data.stats.runs.toLocaleString()}</dd></div>
      </dl>
      {data.stats.runs === 0 ? <div className="card blank"><p>Run a shortcut once and your first day shows up here.</p></div> : (
        <>
          <section className="card" aria-labelledby="chart-title">
            <div className="between">
              <h2 id="chart-title">Time saved per day, last 30 days</h2>
              <button type="button" className="link" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</button>
            </div>
            {table ? <Table days={days} /> : <Chart days={days} />}
          </section>
          <section className="card">
            <h2>By shortcut</h2>
            <table>
              <thead><tr><th scope="col">Shortcut</th><th scope="col" className="num">Runs</th><th scope="col" className="num">Saved</th><th scope="col">Last run</th></tr></thead>
              <tbody>{top.map((item) => (
                <tr key={item.id}><td><a href={`#shortcuts/${item.id}`}>{item.name}</a></td><td className="num">{item.runs}</td>
                  <td className="num">{item.manualMs ? duration(item.savedMs) : 'Not measured'}</td><td>{item.lastRunAt ? ago(item.lastRunAt, now) : ''}</td></tr>
              ))}</tbody>
            </table>
          </section>
        </>
      )}
      <p className="fine">Only counts and durations are kept, on this computer. Runs that stopped early are not counted.</p>
    </>
  );
}

/** A tick step that gives at most four round gridlines, in seconds, minutes or hours. */
function stepFor(max: number): number {
  const units = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 14400, 28800].map((seconds) => seconds * 1000);
  return units.find((unit) => max / unit <= 4) ?? units.at(-1)!;
}

function Chart({ days }: { days: Entry[] }) {
  const [hover, setHover] = useState<number>();
  const max = Math.max(...days.map((day) => day.savedMs), 1000);
  const step = stepFor(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, index) => index * step);
  const shown = hover === undefined ? undefined : days[hover];
  return (
    <div className="chart" role="group" aria-label="Bar chart. Use the arrow keys to read each day." tabIndex={0}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        setHover((at) => Math.min(29, Math.max(0, (at ?? 30) + (event.key === 'ArrowLeft' ? -1 : 1))));
      }} onBlur={() => setHover(undefined)} onPointerLeave={() => setHover(undefined)}>
      <div className="plot">
        {ticks.map((tick) => <div key={tick} className="tick" style={{ bottom: `${(tick / top) * 100}%` }}><span>{tick ? duration(tick) : '0'}</span></div>)}
        <div className="bars">
          {days.map((day, index) => (
            <div key={day.key} className={hover === index ? 'slot on' : 'slot'} onPointerEnter={() => setHover(index)}>
              {day.savedMs > 0 && <i style={{ height: `${(day.savedMs / top) * 100}%` }} />}
            </div>
          ))}
        </div>
        {shown && (
          <div className="tip" role="status" style={{ left: `${((hover! + .5) / 30) * 100}%` }} data-side={hover! > 20 ? 'left' : hover! < 9 ? 'right' : undefined}>
            <b>{duration(shown.savedMs)}</b><span>{dayLabel(shown.time, true)}</span><span>{plural(shown.runs, 'run')}</span>
          </div>
        )}
      </div>
      <div className="dates">{[0, 7, 14, 21, 29].map((index) => <span key={index} style={{ left: `${((index + .5) / 30) * 100}%` }}>{index === 29 ? 'Today' : dayLabel(days[index].time)}</span>)}</div>
    </div>
  );
}

function Table({ days }: { days: Entry[] }) {
  const used = days.filter((day) => day.runs > 0).reverse();
  return (
    <table>
      <thead><tr><th scope="col">Day</th><th scope="col" className="num">Runs</th><th scope="col" className="num">Saved</th></tr></thead>
      <tbody>{used.map((day) => <tr key={day.key}><td>{dayLabel(day.time, true)}</td><td className="num">{day.runs}</td><td className="num">{duration(day.savedMs)}</td></tr>)}
        {!used.length && <tr><td colSpan={3}>No runs in the last 30 days.</td></tr>}</tbody>
    </table>
  );
}
