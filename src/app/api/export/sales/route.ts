import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const month = searchParams.get('month'); // "YYYY-MM"

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: 'Thiếu tham số month (YYYY-MM)' }, { status: 400 });
  }

  // Xác thực user đã đăng nhập
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } },
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'Chưa đăng nhập' }, { status: 401 });
  }

  const from = `${month}-01`;
  const [year, mon] = month.split('-').map(Number);
  const nextMonth = mon === 12 ? `${year + 1}-01-01` : `${year}-${String(mon + 1).padStart(2, '0')}-01`;

  const { data: sales, error } = await supabase
    .from('sales')
    .select('sale_date, sold_at, cake_type, quantity, unit_price, amount, source, staff, note')
    .gte('sale_date', from)
    .lt('sale_date', nextMonth)
    .order('sale_date', { ascending: true })
    .order('sold_at', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const rows = sales ?? [];

  // Tên tháng hiển thị theo định dạng Việt
  const [y, m] = month.split('-');
  const monthLabel = `T${parseInt(m)}/${y}`;

  // Build CSV với UTF-8 BOM để Excel mở đúng tiếng Việt
  const lines: string[] = [
    `BÁO CÁO BÁN HÀNG CHI TIẾT - ${monthLabel}`,
    '',
    'Ngày,Giờ,Loại bánh,Số lượng,Đơn giá (đ),Thành tiền (đ),Nguồn,Nhân viên,Ghi chú',
  ];

  let totalQty = 0;
  let totalAmount = 0;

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

    lines.push(
      [
        s.sale_date,
        time,
        s.cake_type ?? '',
        qty,
        Number(s.unit_price),
        amount,
        s.source ?? '',
        s.staff ?? '',
        (s.note ?? '').replace(/,/g, ' '),
      ].join(','),
    );
  }

  lines.push('');
  lines.push(`TỔNG,,,,,,${totalQty},,${totalAmount}`);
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
