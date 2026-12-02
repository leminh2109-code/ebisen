import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const from = searchParams.get('from'); // YYYY-MM-DD
  const to   = searchParams.get('to');   // YYYY-MM-DD

  if (!from || !to || !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return NextResponse.json({ error: 'Thiếu tham số from/to (YYYY-MM-DD)' }, { status: 400 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });

  const { data: sales, error } = await supabase
    .from('sales')
    .select('sale_date, sold_at, cake_type, quantity, unit_price, amount, source, staff, note')
    .gte('sale_date', from)
    .lte('sale_date', to)
    .order('sale_date', { ascending: true })
    .order('sold_at', { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const rows = sales ?? [];
  const viDate = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };

  const lines: string[] = [
    `BÁO CÁO BÁN HÀNG CHI TIẾT - ${viDate(from)} → ${viDate(to)}`,
    '',
    'Ngày,Giờ,Loại bánh,Số lượng,Đơn giá (đ),Thành tiền (đ),Nguồn,Nhân viên,Ghi chú',
  ];

  let totalQty = 0, totalAmount = 0;
  for (const s of rows) {
    const time = s.sold_at
      ? new Date(s.sold_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })
      : '';
    const qty = Number(s.quantity), amount = Number(s.amount);
    totalQty += qty; totalAmount += amount;
    lines.push([s.sale_date, time, s.cake_type ?? '', qty, Number(s.unit_price), amount, s.source ?? '', s.staff ?? '', (s.note ?? '').replace(/,/g, ' ')].join(','));
  }

  lines.push('', `TỔNG,,,,,,${totalQty},,${totalAmount}`, `Số lần bán: ${rows.length}`);

  const filename = `banh-tom-ebisen-${from}_${to}.csv`;
  return new NextResponse('﻿' + lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  });
}
