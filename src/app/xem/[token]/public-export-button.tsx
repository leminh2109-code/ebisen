'use client';

import { useState } from 'react';

interface Props {
  token: string;
  availableMonths: string[]; // ["2026-12", "2026-11", ...]
}

export function PublicExportButton({ token, availableMonths }: Props) {
  const [month, setMonth] = useState(availableMonths[0] ?? '');
  const [loading, setLoading] = useState(false);

  const monthLabel = (m: string) => {
    const [y, mo] = m.split('-');
    return `Tháng ${parseInt(mo)}/${y}`;
  };

  const handleExport = async () => {
    if (!month) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/export/sales-public?token=${token}&month=${month}`);
      if (!res.ok) throw new Error('Lỗi xuất file');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `banh-tom-ebisen-${month}.csv`;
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
      <select
        value={month}
        onChange={(e) => setMonth(e.target.value)}
        className="rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-accent"
      >
        {availableMonths.map((m) => (
          <option key={m} value={m}>
            {monthLabel(m)}
          </option>
        ))}
      </select>
      <button
        onClick={handleExport}
        disabled={loading}
        className="rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium hover:bg-surface disabled:opacity-50"
      >
        {loading ? 'Đang xuất…' : '↓ Xuất CSV'}
      </button>
    </div>
  );
}
