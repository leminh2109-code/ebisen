'use client';

import { useState } from 'react';

interface Props {
  availableMonths: string[]; // ["2026-12", "2026-11", ...] sorted desc
}

/** Thứ Hai của tuần chứa ngày d */
function weekStart(d: Date) {
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day;
  const r = new Date(d);
  r.setDate(d.getDate() + diff);
  return r;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function lastDay(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return isoDate(new Date(y, m, 0)); // ngày 0 của tháng kế = ngày cuối tháng hiện tại
}

function viDate(iso: string) {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function ExportButton({ availableMonths }: Props) {
  const latestMonth = availableMonths[0] ?? '';
  const latestYear = latestMonth ? latestMonth.slice(0, 4) : new Date().getFullYear().toString();

  const today = new Date();
  const ws = weekStart(today);
  const we = new Date(ws); we.setDate(ws.getDate() + 6);

  const presets = latestMonth
    ? [
        { label: 'Tuần này', from: isoDate(ws), to: isoDate(we) },
        {
          label: `Tháng ${parseInt(latestMonth.slice(5))}/${latestYear}`,
          from: `${latestMonth}-01`,
          to: lastDay(latestMonth),
        },
        { label: `Năm ${latestYear}`, from: `${latestYear}-01-01`, to: `${latestYear}-12-31` },
      ]
    : [];

  const defaultFrom = latestMonth ? `${latestMonth}-01` : isoDate(today);
  const defaultTo = latestMonth ? lastDay(latestMonth) : isoDate(today);

  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [loading, setLoading] = useState(false);

  const activePreset = presets.find((p) => p.from === from && p.to === to)?.label ?? null;

  const applyPreset = (p: { from: string; to: string }) => {
    setFrom(p.from);
    setTo(p.to);
  };

  const handleExport = async () => {
    if (!from || !to) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/export/sales?from=${from}&to=${to}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `banh-tom-ebisen-${from}_${to}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert('Không thể xuất file. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  if (availableMonths.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Date range inputs */}
      <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm">
        <span className="tabular text-foreground">{viDate(from)}</span>
        <input
          type="date"
          value={from}
          max={to}
          onChange={(e) => setFrom(e.target.value)}
          className="w-0 opacity-0 absolute"
          aria-label="Từ ngày"
          id="export-from"
        />
        <label htmlFor="export-from" className="cursor-pointer text-muted">
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
          </svg>
        </label>
      </div>

      <span className="text-muted text-sm">→</span>

      <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-sm">
        <span className="tabular text-foreground">{viDate(to)}</span>
        <input
          type="date"
          value={to}
          min={from}
          onChange={(e) => setTo(e.target.value)}
          className="w-0 opacity-0 absolute"
          aria-label="Đến ngày"
          id="export-to"
        />
        <label htmlFor="export-to" className="cursor-pointer text-muted">
          <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M6 2a1 1 0 00-1 1v1H4a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a1 1 0 10-2 0v1H7V3a1 1 0 00-1-1zm0 5a1 1 0 000 2h8a1 1 0 100-2H6z" clipRule="evenodd" />
          </svg>
        </label>
      </div>

      {/* Quick presets */}
      {presets.map((p) => (
        <button
          key={p.label}
          type="button"
          onClick={() => applyPreset(p)}
          className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
            activePreset === p.label
              ? 'bg-accent/15 text-accent'
              : 'border border-border hover:bg-surface text-foreground'
          }`}
        >
          {p.label}
        </button>
      ))}

      <button
        onClick={handleExport}
        disabled={loading || !from || !to}
        className="rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-surface disabled:opacity-50"
      >
        {loading ? 'Đang xuất…' : '↓ Xuất CSV'}
      </button>
    </div>
  );
}
