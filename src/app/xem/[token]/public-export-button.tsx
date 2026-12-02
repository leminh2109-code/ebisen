'use client';

import { useState, useRef, useEffect } from 'react';

interface Props {
  token: string;
  availableMonths: string[];
}

const monthLabel = (m: string) => {
  const [y, mo] = m.split('-');
  return `T${parseInt(mo)}/${y}`;
};

export function PublicExportButton({ token, availableMonths }: Props) {
  const [selected, setSelected] = useState<Set<string>>(
    availableMonths.length > 0 ? new Set([availableMonths[0]]) : new Set(),
  );
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const toggle = (m: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(m) ? next.delete(m) : next.add(m);
      return next;
    });

  const label =
    selected.size === 0
      ? 'Chọn tháng'
      : selected.size === 1
        ? monthLabel([...selected][0])
        : `${selected.size} tháng`;

  const handleExport = async () => {
    if (selected.size === 0) return;
    setLoading(true);
    setOpen(false);
    try {
      const months = [...selected].sort().join(',');
      const res = await fetch(`/api/export/sales-public?token=${token}&months=${months}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const name = selected.size === 1 ? [...selected][0] : `${[...selected].sort()[0]}_to_${[...selected].sort().pop()}`;
      a.download = `banh-tom-ebisen-${name}.csv`;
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
    <div className="flex items-center gap-2">
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
        >
          <span>{label}</span>
          <svg className="h-3.5 w-3.5 text-muted" viewBox="0 0 16 16" fill="currentColor">
            <path d="M4 6l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round"/>
          </svg>
        </button>

        {open && (
          <div className="absolute right-0 top-full z-50 mt-1 min-w-[140px] rounded-lg border border-border bg-background shadow-lg">
            <div className="max-h-60 overflow-y-auto py-1">
              {availableMonths.map((m) => (
                <label
                  key={m}
                  className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm hover:bg-surface"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(m)}
                    onChange={() => toggle(m)}
                    className="accent-accent"
                  />
                  {monthLabel(m)}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      <button
        onClick={handleExport}
        disabled={loading || selected.size === 0}
        className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-surface disabled:opacity-50"
      >
        {loading ? 'Đang xuất…' : '↓ Xuất CSV'}
      </button>
    </div>
  );
}
