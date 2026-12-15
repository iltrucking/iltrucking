"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ArrowDownRight, ChartNoAxesCombined } from "lucide-react";
import type { Daily } from "../../../../src/staff/overview";

const metrics = { seats: "Confirmed seats", booked: "Booked value", guests: "Non-member seats" };
type Metric = keyof typeof metrics;
const format = (value: number, key: Metric, compact = false) =>
  key === "booked"
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: 0,
        notation: compact ? "compact" : "standard",
      }).format(value / 100)
    : value.toLocaleString("en-US");
const label = (day: string) =>
  new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function Performance({ days, needsSetup }: { days: Daily[]; needsSetup: boolean }) {
  const [period, setPeriod] = useState(30),
    [metric, setMetric] = useState<Metric>("seats"),
    [point, setPoint] = useState<number | null>(null);
  const current = days.slice(-period),
    previous = days.slice(-period * 2, -period);
  const sum = (rows: Daily[], key: Metric) => rows.reduce((total, r) => total + r[key], 0);
  const max = Math.max(1, ...current.concat(previous).map((day) => day[metric]));
  const step = Math.ceil(max / 4);
  const x = (i: number) => (100 * i) / (period - 1);
  const y = (v: number) => 100 - (v * 25) / step;
  const line = (rows: Daily[]) =>
    rows
      .map((r, i) =>
        i === 0
          ? "M0 " + y(r[metric])
          : `C${x(i - 0.62)} ${y(rows[i - 1][metric])} ${x(i - 0.38)} ${y(r[metric])} ${x(i)} ${y(r[metric])}`,
      )
      .join(" ");
  const focus = point ?? current.reduce((a, r, i) => (r[metric] >= current[a][metric] ? i : a), 0);
  const value = current[focus][metric];
  const title = label(current[focus].day) + "  ·  " + format(value, metric);
  return (
    <section className="panel trend">
      <header className="row">
        <h2>Event performance</h2>
        <label className="select">
          <select
            aria-label="Reporting period"
            value={period}
            onChange={(e) => {
              setPoint(null);
              setPeriod(Number(e.target.value));
            }}
          >
            {[7, 14, 30].map((n) => (
              <option value={n} key={n}>
                Last {n} days
              </option>
            ))}
          </select>
        </label>
      </header>
      <div className="metric-row">
        {(Object.keys(metrics) as Metric[]).map((key) => {
          const total = sum(current, key),
            prior = sum(previous, key);
          const delta = prior ? ((total - prior) * 100) / prior : null;
          const Arrow = total >= prior ? ArrowUpRight : ArrowDownRight;
          return (
            <button
              type="button"
              key={key}
              className={"metric " + (metric === key ? "on" : "")}
              aria-pressed={metric === key}
              title={format(total, key) + " vs. " + format(prior, key) + " in the previous period"}
              onClick={() => {
                setMetric(key);
                setPoint(null);
              }}
            >
              <small>{metrics[key]}</small>
              <span>
                {format(total, key, total > (key === "booked" ? 9999999 : 99999))}
                {delta !== null && delta !== 0 && (
                  <em className={delta < 0 ? "down" : ""}>
                    <Arrow size={13} />
                    {Math.abs(delta).toFixed(1)}%
                  </em>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {sum(current, metric) + sum(previous, metric) > 0 ? (
        <>
          <div className="chart-wrap">
            <div
              className="plot"
              role="slider"
              aria-label={metrics[metric] + " by day"}
              aria-valuetext={title}
              aria-valuenow={focus + 1}
              aria-valuemin={1}
              aria-valuemax={period}
              tabIndex={0}
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setPoint(
                  Math.max(0, Math.min(period - 1, Math.round(((e.clientX - r.left) * (period - 1)) / r.width))),
                );
              }}
              onPointerLeave={() => setPoint(null)}
              onKeyDown={(e) => {
                if (e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  setPoint(
                    Math.max(
                      0,
                      Math.min(period - 1, focus + (["ArrowLeft", "ArrowDown"].includes(e.key) ? -1 : 1)),
                    ),
                  );
                }
              }}
            >
              {[4, 3, 2, 1, 0].map((n) => (
                <div key={n} className="gridline" style={{ top: y(n * step) + "%" }}>
                  <span>{format(n * step, metric, true)}</span>
                </div>
              ))}
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="var(--chart)" stopOpacity=".22" />
                    <stop offset="1" stopColor="var(--chart)" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={line(current) + " L100 100 L0 100 Z"} fill="url(#area)" />
                <path
                  d={line(previous)}
                  stroke="var(--faint)"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="1.65"
                  strokeDasharray="4 5"
                  fill="none"
                />
                <path
                  d={line(current)}
                  stroke="var(--chart)"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth="2.6"
                  fill="none"
                />
              </svg>
              {[0, 1, 2, 3, 4, 5, 6].map((i) => {
                const j = Math.round((i * (period - 1)) / 6);
                return (
                  <span className={"xaxis tick" + i} key={i} style={{ left: x(j) + "%" }}>
                    {label(current[j].day)}
                  </span>
                );
              })}
              <div className="tracker" style={{ left: x(focus) + "%" }}>
                <i style={{ top: y(value) + "%" }} />
                <span
                  style={{
                    top: y(value) + "%",
                    transform: `translate(${x(focus) < 20 ? "-10" : x(focus) > 80 ? "-95" : "-50"}%,${y(value) < 15 ? 50 : -148}%)`,
                  }}
                >
                  {title}
                </span>
              </div>
            </div>
          </div>
          <div className="legend">
            <i />
            Selected period
            <i />
            Previous {period} days
          </div>
        </>
      ) : (
        <div className="chart-empty">
          <ChartNoAxesCombined size={29} />
          <strong>No {metrics[metric].toLowerCase()} yet</strong>
          <p>Activity will appear here as bookings come in.</p>
          {needsSetup && (
            <Link className="link" href="/staff/events?view=setup">
              Finish registration setup <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      )}
      <div className="event-hint">
        {metric === "guests"
          ? "Seats linked to companies without active membership. Pending matches are excluded."
          : metric === "booked"
            ? "Confirmed bookings at recorded prices. This amount excludes cancellations and does not show payments collected."
            : "Confirmed seats by booking date, including seats in teams and packages."}
      </div>
    </section>
  );
}
