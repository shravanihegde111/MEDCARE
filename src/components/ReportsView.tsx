import { useCallback, useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { apiRequest } from '../lib/api.ts';
import type { ReportsData } from '../types.ts';

export function ReportsView() {
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<ReportsData>('/reports');
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Failed to load adherence analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading && !data) {
    return <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />;
  }

  if (error) {
    return (
      <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const { daily, weekly, monthly, dailySeries, medicineBreakdown } = data;

  const totalMonthly = monthly.total || 1;
  const takenPct = Math.round((monthly.taken / totalMonthly) * 100);
  const skippedPct = Math.round((monthly.skipped / totalMonthly) * 100);
  const missedPct = Math.round((monthly.missed / totalMonthly) * 100);
  const pendingPct = Math.max(0, 100 - takenPct - skippedPct - missedPct);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Reports &amp; Analytics</h1>
        <p className="mt-1 text-sm text-slate-500">
          Adherence Percentage = (Taken Doses / Total Scheduled Doses) × 100.
        </p>
      </div>

      {/* Daily / Weekly / Monthly Adherence Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { label: 'Daily Adherence (Today)', stats: daily },
          { label: 'Weekly Adherence (7 Days)', stats: weekly },
          { label: 'Monthly Adherence (30 Days)', stats: monthly },
        ].map((item) => (
          <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <p className="text-sm font-medium text-slate-500">{item.label}</p>
            <div className="flex items-baseline justify-between">
              <p className="font-display text-3xl font-bold text-blue-700 tabular-nums">
                {item.stats.adherencePercentage}%
              </p>
              <span className="font-mono text-xs tabular-nums text-slate-500">
                {item.stats.taken} / {item.stats.total} taken
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-300"
                style={{ width: `${Math.min(100, item.stats.adherencePercentage)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums pt-1">
              <span>Taken: {item.stats.taken}</span>
              <span>Skipped: {item.stats.skipped}</span>
              <span>Missed: {item.stats.missed}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 14-Day Daily Adherence SVG Bar Chart */}
        <section className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                14-Day Adherence Trend
              </h2>
              <p className="text-xs text-slate-500">
                Daily percentage of scheduled doses confirmed as taken
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs bg-blue-600" />
                Adherence %
              </span>
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 220"
              className="w-full min-w-[540px] h-56"
              role="img"
              aria-label="14-day medicine adherence bar chart"
            >
              {/* Grid lines */}
              {[0, 25, 50, 75, 100].map((val) => {
                const y = 180 - (val / 100) * 150;
                return (
                  <g key={val}>
                    <line x1="42" y1={y} x2="685" y2={y} stroke="#e2e8f0" strokeWidth="1" />
                    <text
                      x="34"
                      y={y + 4}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64748b"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {val}%
                    </text>
                  </g>
                );
              })}

              {dailySeries.map((day, idx) => {
                const barWidth = 28;
                const gap = 17;
                const x = 52 + idx * (barWidth + gap);
                const height = (day.adherencePercentage / 100) * 150;
                const y = 180 - height;
                const shortDate = day.date.slice(5); // MM-DD

                return (
                  <g key={day.date}>
                    <rect x={x} y={30} width={barWidth} height={150} rx="4" fill="#f1f5f9" />
                    {day.total > 0 && (
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={Math.max(2, height)}
                        rx="4"
                        fill={day.adherencePercentage >= 80 ? '#2563eb' : day.adherencePercentage >= 50 ? '#6366f1' : '#d97706'}
                      >
                        <title>
                          {day.date}: {day.adherencePercentage}% ({day.taken}/{day.total} taken)
                        </title>
                      </rect>
                    )}
                    <text
                      x={x + barWidth / 2}
                      y={200}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#64748b"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {shortDate}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>

        {/* 30-Day Status Distribution */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              30-Day Dose Breakdown
            </h2>
            <p className="text-xs text-slate-500">
              Total scheduled doses: <span className="font-mono tabular-nums">{monthly.total}</span>
            </p>
          </div>

          {monthly.total === 0 ? (
            <div className="py-10 text-center">
              <BarChart3 className="h-7 w-7 text-slate-300 mx-auto" aria-hidden="true" />
              <p className="mt-2 text-xs text-slate-500">No doses recorded in the last 30 days.</p>
            </div>
          ) : (
            <>
              <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100">
                {takenPct > 0 && <div style={{ width: `${takenPct}%` }} className="bg-emerald-600" />}
                {pendingPct > 0 && <div style={{ width: `${pendingPct}%` }} className="bg-amber-500" />}
                {skippedPct > 0 && <div style={{ width: `${skippedPct}%` }} className="bg-slate-400" />}
                {missedPct > 0 && <div style={{ width: `${missedPct}%` }} className="bg-red-600" />}
              </div>

              <div className="space-y-3 text-sm">
                {[
                  { label: 'Taken', count: monthly.taken, pct: takenPct, color: 'bg-emerald-600' },
                  { label: 'Pending', count: monthly.pending, pct: pendingPct, color: 'bg-amber-500' },
                  { label: 'Skipped', count: monthly.skipped, pct: skippedPct, color: 'bg-slate-400' },
                  { label: 'Missed', count: monthly.missed, pct: missedPct, color: 'bg-red-600' },
                ].map((row) => (
                  <div key={row.label} className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <span className={`h-2.5 w-2.5 rounded-xs ${row.color}`} />
                      <span className="text-slate-700">{row.label}</span>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-600">
                      {row.count} ({row.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Medicine-wise Consumption History */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Medicine-Wise Consumption (Last 30 Days)
          </h2>
        </div>

        {medicineBreakdown.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">
            No medicine consumption data available yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Medicine</th>
                  <th className="py-3 px-4">Dosage</th>
                  <th className="py-3 px-4 text-right">Scheduled</th>
                  <th className="py-3 px-4 text-right">Taken</th>
                  <th className="py-3 px-4 text-right">Skipped</th>
                  <th className="py-3 px-4 text-right">Missed</th>
                  <th className="py-3 px-4 text-right">Adherence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {medicineBreakdown.map((item) => (
                  <tr key={`${item.medicineName}-${item.dosageLabel}`}>
                    <td className="py-3 px-4 font-medium text-slate-900">{item.medicineName}</td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-600">
                      {item.dosageLabel}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700">
                      {item.total}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-emerald-700 font-semibold">
                      {item.taken}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-600">
                      {item.skipped}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-red-600">
                      {item.missed}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums font-semibold text-blue-700">
                      {item.adherencePercentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
