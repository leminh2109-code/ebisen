-- Thêm banh_per_unit vào public_sales_view để link xem tính đúng số bánh hộp.
create or replace function public.public_sales_view(p_token text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ok boolean;
begin
  select exists(
    select 1 from public.public_view_tokens where token = p_token and active
  ) into v_ok;

  if not v_ok then
    return json_build_object('valid', false);
  end if;

  return json_build_object(
    'valid', true,
    'sales', coalesce((
      select json_agg(json_build_object(
        'id',            s.id,
        'sale_date',     s.sale_date,
        'sold_at',       s.sold_at,
        'cake_type',     s.cake_type,
        'quantity',      s.quantity,
        'unit_price',    s.unit_price,
        'amount',        s.amount,
        'source',        s.source,
        'banh_per_unit', coalesce(m.cakes_per_unit, 1)
      ) order by s.sale_date desc, s.sold_at desc)
      from public.sales s
      left join public.menu m on m.id = s.menu_item_id
    ), '[]'::json)
  );
end;
$$;
