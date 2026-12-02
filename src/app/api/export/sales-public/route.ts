import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const token = searchParams.get('token');
  const raw = searchParams.get('months') ?? searchParams.get('month') ?? '';
  const months = raw.split(',').filter((m) => /^\d{4}-\d{2}$/.test(m.trim())).map((m) => m.trim());

  if (!token) return NextResponse.json({ error: 'Thiếu token' }, { status: 400 });
  if (months.length === 0) return NextResponse.json({ error: 'Thiếu tham số months (YYYY-MM)' }, { status: 400 });

  const { data: tokenRow } = await adminClient
    .from('public_view_tokens')
    .select('id')
    .eq('token', token)
    .eq('active', true)
    .maybeSingle();

  if (!tokenRow) return NextResponse.json({ error: 'Token không hợp lệ hoặc đã hết hiệu lực' }, { status: 403 });

  const sorted = [...months].sort();
  const from = `${sorted[0]}-01`;
  const lastMonth = sorted[sorted.length - 1];
  const [y2, m2] = lastMonth.split('-').map(Number);
  const to = m2 === 12 ? `${y2 + 1}-01-01` : `${y2}-${String(m2 + 1).padStart(2, '0')}-01`;

  const { data: sales, error } = await adminClient
    .from('sales')
    .select('sale_date, sold_at, cake_type, quantity, unit_price, amount, source')
    .gte('sale_date', from)
    .lt('sale_date', to)
    .order('sale_date', { ascending: true })
    .order('sold_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const monthSet = new Set(months);
  const rows = (sales ?? []).filter((s) => monthSet.has(s.sale_date.slice(0, 7)));

  const monthLabel = (m: string) => { const [y, mo] = m.split('-'); return `T${parseInt(mo)}/${y}`; };
  const title = months.length === 1
    ? `BÁO CÁO BÁN HÀNG CHI TIẾT - ${monthLabel(months[0])}`
    : `BÁO CÁO BÁN HÀNG CHI TIẾT - ${months.map(monthLabel).join(', ')}`;

  const lines: string[] = [title, 'EBISEN - Trạm V52', '', 'Ngày,Giờ,Loại bánh,Số lượng,Đơn giá (đ),Thành tiền (đ),Nguồn'];

  let totalQty = 0, totalAmount = 0, totalTm = 0, totalCk = 0;
  for (const s of rows) {
    const time = s.sold_at
      ? new Date(s.sold_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })
      : '';
    const qty = Number(s.quantity), amount = Number(s.amount);
    totalQty += qty; totalAmount += amount;
    if (s.source === 'TM') totalTm += amount;
    else if (s.source === 'CK') totalCk += amount;
    lines.push([s.sale_date, time, s.cake_type ?? '', qty, Number(s.unit_price), amount, s.source ?? ''].join(','));
  }

  lines.push('', `TỔNG,,,${totalQty},,${totalAmount},`, `,,Tiền mặt,,,${totalTm},`, `,,Chuyển khoản,,,${totalCk},`, `Số lần bán: ${rows.length}`);

  const filename = months.length === 1
    ? `banh-tom-ebisen-${months[0]}.csv`
    : `banh-tom-ebisen-${sorted[0]}_to_${sorted[sorted.length - 1]}.csv`;

  return new NextResponse('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
