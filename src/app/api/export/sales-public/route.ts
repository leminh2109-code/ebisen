import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

// Dùng service_role để validate token + đọc sales (server-side only, không ra client)
const adminClient = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
);

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const token = searchParams.get('token');
  const month = searchParams.get('month'); // "YYYY-MM"

  if (!token) {
    return NextResponse.json({ error: 'Thiếu token' }, { status: 400 });
  }
  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Thiếu tham số month (YYYY-MM)' }, { status: 400 });
  }

  // Validate token link xem công khai
  const { data: tokenRow } = await adminClient
    .from('public_view_tokens')
    .select('id')
    .eq('token', token)
    .eq('active', true)
    .maybeSingle();

  if (!tokenRow) {
    return NextResponse.json({ error: 'Token không hợp lệ hoặc đã hết hiệu lực' }, { status: 403 });
  }

  const from = `${month}-01`;
  const [year, mon] = month.split('-').map(Number);
  const nextMonth = mon === 12
    ? `${year + 1}-01-01`
    : `${year}-${String(mon + 1).padStart(2, '0')}-01`;

  const { data: sales, error } = await adminClient
    .from('sales')
    .select('sale_date, sold_at, cake_type, quantity, unit_price, amount, source')
    .gte('sale_date', from)
    .lt('sale_date', nextMonth)
    .order('sale_date', { ascending: true })
    .order('sold_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = sales ?? [];
  const [y, m] = month.split('-');
  const monthLabel = `T${parseInt(m)}/${y}`;

  const lines: string[] = [
    `BÁO CÁO BÁN HÀNG CHI TIẾT - ${monthLabel}`,
    `EBISEN - Trạm V52`,
    '',
    'Ngày,Giờ,Loại bánh,Số lượng,Đơn giá (đ),Thành tiền (đ),Nguồn',
  ];

  let totalQty = 0;
  let totalAmount = 0;
  let totalTm = 0;
  let totalCk = 0;

  for (const s of rows) {
    const time = s.sold_at
      ? new Date(s.sold_at).toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Ho_Chi_Minh',
        })
      : '';
    const qty = Number(s.quantity);
    const amount = Number(s.amount);
    totalQty += qty;
    totalAmount += amount;
    if (s.source === 'TM') totalTm += amount;
    else if (s.source === 'CK') totalCk += amount;

    lines.push(
      [s.sale_date, time, s.cake_type ?? '', qty, Number(s.unit_price), amount, s.source ?? ''].join(','),
    );
  }

  lines.push('');
  lines.push(`TỔNG,,,${totalQty},,${totalAmount},`);
  lines.push(`,,Tiền mặt,,,${totalTm},`);
  lines.push(`,,Chuyển khoản,,,${totalCk},`);
  lines.push(`Số lần bán: ${rows.length}`);

  const csv = '﻿' + lines.join('\r\n');
  const filename = `banh-tom-ebisen-${month}.csv`;

  return new NextResponse(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
