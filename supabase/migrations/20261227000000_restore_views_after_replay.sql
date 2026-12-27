-- Khôi phục các view bị ghi đè khi `db push` ngày 02/12/2026 chạy lại migration cũ.

drop view if exists public.pnl_by_month;
drop view if exists public.material_cost_by_month;
drop view if exists public.material_inventory;
drop view if exists public.banh_out_by_month;
drop view if exists public.shrimp_cost_by_month;
drop view if exists public.shrimp_used_by_month;
drop view if exists public.customer_stats;

create view public.banh_out_by_month
with (security_invoker = on) as
  with s_tui as (
    -- Túi: đơn không tích no_bag VÀ không phải hộp combo
    select date_trunc('month', s.sale_date)::date as month, sum(s.quantity) as q
    from public.sales s
    join public.menu m on m.id = s.menu_item_id
    where s.no_bag = false
      and coalesce(m.is_box, false) = false
    group by 1
  ),
  s_tem as (
    -- Tem: chỉ đơn không phải hộp (hộp không dùng tem)
    select date_trunc('month', s.sale_date)::date as month, sum(s.quantity) as q
    from public.sales s
    join public.menu m on m.id = s.menu_item_id
    where coalesce(m.is_box, false) = false
    group by 1
  ),
  g_tui as (
    -- Bánh tặng túi: chỉ tặng không phải hộp
    select date_trunc('month', g.gift_date)::date as month, sum(g.quantity) as q
    from public.shrimp_gifts g
    join public.menu m on m.id = g.menu_item_id
    where coalesce(m.is_box, false) = false
    group by 1
  ),
  g_tem as (
    -- Bánh tặng tem: chỉ tặng không phải hộp
    select date_trunc('month', g.gift_date)::date as month, sum(g.quantity) as q
    from public.shrimp_gifts g
    join public.menu m on m.id = g.menu_item_id
    where coalesce(m.is_box, false) = false
    group by 1
  ),
  months as (
    select month from s_tem
    union select month from g_tem
  )
  select
    m.month,
    coalesce(s_tui.q, 0) + coalesce(g_tui.q, 0)  as tui_out,
    coalesce(s_tem.q, 0) + coalesce(g_tem.q, 0)  as tem_out,
    coalesce(s_tem.q, 0) + coalesce(g_tem.q, 0)  as banh_out
  from months m
  left join s_tui on s_tui.month = m.month
  left join s_tem on s_tem.month = m.month
  left join g_tui on g_tui.month = m.month
  left join g_tem on g_tem.month = m.month
  order by m.month;

create view public.material_inventory
with (security_invoker = on) as
  select
    ms.material,
    ms.total_in,
    ms.total_cost_in,
    ms.unit_cost,
    ms.start_date,
    coalesce((
      select sum(case when ms.material = 'tui' then bo.tui_out else bo.tem_out end)
      from public.banh_out_by_month bo
      where bo.month >= date_trunc('month', ms.start_date)::date
    ), 0) as used,
    ms.total_in - coalesce((
      select sum(case when ms.material = 'tui' then bo.tui_out else bo.tem_out end)
      from public.banh_out_by_month bo
      where bo.month >= date_trunc('month', ms.start_date)::date
    ), 0) as on_hand,
    (ms.total_in - coalesce((
      select sum(case when ms.material = 'tui' then bo.tui_out else bo.tem_out end)
      from public.banh_out_by_month bo
      where bo.month >= date_trunc('month', ms.start_date)::date
    ), 0)) * ms.unit_cost as inventory_value
  from public.material_summary ms;

create view public.material_cost_by_month
with (security_invoker = on) as
  select
    bo.month,
    coalesce(sum(bo.tui_out * ms.unit_cost) filter (
      where ms.material = 'tui' and bo.month >= date_trunc('month', ms.start_date)::date
    ), 0) as tui_cost,
    coalesce(sum(bo.tem_out * ms.unit_cost) filter (
      where ms.material = 'tem' and bo.month >= date_trunc('month', ms.start_date)::date
    ), 0) as tem_cost,
    coalesce(
      sum(bo.tui_out * ms.unit_cost) filter (
        where ms.material = 'tui' and bo.month >= date_trunc('month', ms.start_date)::date
      ) +
      sum(bo.tem_out * ms.unit_cost) filter (
        where ms.material = 'tem' and bo.month >= date_trunc('month', ms.start_date)::date
      ),
    0) as material_cost
  from public.banh_out_by_month bo
  cross join public.material_summary ms
  group by bo.month
  order by bo.month;

create view public.shrimp_used_by_month
with (security_invoker = on) as
  select
    month,
    coalesce(sum(shrimp_used), 0) as shrimp_used
  from (
    -- tôm bán
    select
      date_trunc('month', s.sale_date)::date as month,
      sum(
        case
          when m.is_box and s.box_1tom is not null
            then s.quantity * (s.box_1tom * 1 + s.box_2tom * 2)
          else s.quantity * m.shrimp_per_unit
        end
      ) as shrimp_used
    from public.sales s
    join public.menu m on m.id = s.menu_item_id
    where m.shrimp_per_unit > 0
    group by date_trunc('month', s.sale_date)

    union all

    -- tôm tặng
    select
      date_trunc('month', g.gift_date)::date as month,
      sum(g.quantity * m.shrimp_per_unit)    as shrimp_used
    from public.shrimp_gifts g
    join public.menu m on m.id = g.menu_item_id
    where m.shrimp_per_unit > 0
    group by date_trunc('month', g.gift_date)

    union all

    -- tôm siêu thị (giao hộp)
    select
      date_trunc('month', batch_date)::date   as month,
      sum(quantity_in * shrimp_per_box)       as shrimp_used
    from public.supermarket_batches
    where shrimp_per_box > 0
    group by date_trunc('month', batch_date)
  ) src
  group by month
  order by month;

create view public.shrimp_cost_by_month
with (security_invoker = on) as
  select
    su.month,
    round(su.shrimp_used * coalesce(si.unit_cost, 0)) as shrimp_cost
  from public.shrimp_used_by_month su
  cross join lateral (
    select case when total_in > 0 then total_cost_in / total_in else 0 end as unit_cost
    from public.shrimp_inventory
    limit 1
  ) si
  where su.month >= '2026-08-01';

create view public.customer_stats
with (security_invoker = on) as
  select
    c.id,
    c.phone,
    c.name,
    c.address,
    c.note,
    c.created_at,
    -- Số lượt mua (customer_orders)
    count(o.id)                                                                as order_count,
    -- Bánh mua (customer_orders, tính cakes_per_unit)
    coalesce(sum(
      o.quantity * case when coalesce(m_o.is_box, false)
                        then coalesce(m_o.cakes_per_unit, m_o.shrimp_per_unit, 1)
                        else 1 end
    ), 0)                                                                      as purchase_qty,
    -- Bánh tặng gắn khách này (shrimp_gifts, tính cakes_per_unit)
    coalesce((
      select sum(g.quantity * coalesce(m_g.cakes_per_unit, 1))
      from public.shrimp_gifts g
      join public.menu m_g on m_g.id = g.menu_item_id
      where g.customer_id = c.id
    ), 0)                                                                      as gift_qty,
    -- Tổng bánh = mua + tặng
    coalesce(sum(
      o.quantity * case when coalesce(m_o.is_box, false)
                        then coalesce(m_o.cakes_per_unit, m_o.shrimp_per_unit, 1)
                        else 1 end
    ), 0)
    + coalesce((
      select sum(g.quantity * coalesce(m_g.cakes_per_unit, 1))
      from public.shrimp_gifts g
      join public.menu m_g on m_g.id = g.menu_item_id
      where g.customer_id = c.id
    ), 0)                                                                      as total_qty,
    min(o.order_date)                                                          as first_order,
    max(o.order_date)                                                          as last_order,
    mode() within group (order by o.cake_type)                                 as top_cake
  from public.customers c
  left join public.customer_orders o on o.customer_id = c.id
  left join public.menu m_o on m_o.id = o.menu_item_id
  group by c.id, c.phone, c.name, c.address, c.note, c.created_at
  order by (
    coalesce(max(o.order_date), '1970-01-01'::date)
  ) desc nulls last;

create view public.pnl_by_month
with (security_invoker = on) as
select
  m.month,
  coalesce(r.revenue,          0)                     as revenue,
  coalesce(x.expenses,         0)                     as cash_expenses,
  coalesce(mc.material_cost,   0)                     as material_cost,
  coalesce(bc.box_cost,        0)                     as box_cost,
  coalesce(sc.shrimp_cost,     0)                     as shrimp_cost,
  coalesce(ic.ingredient_cost, 0)                     as ingredient_cost,
  coalesce(cc.consumable_cost, 0)                     as consumable_cost,
  coalesce(bon.bonus_cost,     0)                     as bonus_cost,
  coalesce(sal.salary_cost,    0)                     as salary_cost,
  round(coalesce(r.revenue,    0) * 0.30)             as station_share,
  coalesce(x.expenses,         0)
    + coalesce(mc.material_cost,   0)
    + coalesce(bc.box_cost,        0)
    + coalesce(sc.shrimp_cost,     0)
    + coalesce(ic.ingredient_cost, 0)
    + coalesce(cc.consumable_cost, 0)
    + coalesce(bon.bonus_cost,     0)
    + coalesce(sal.salary_cost,    0)
    + round(coalesce(r.revenue,    0) * 0.30)         as expenses,
  coalesce(r.revenue,          0)
    - coalesce(x.expenses,         0)
    - coalesce(mc.material_cost,   0)
    - coalesce(bc.box_cost,        0)
    - coalesce(sc.shrimp_cost,     0)
    - coalesce(ic.ingredient_cost, 0)
    - coalesce(cc.consumable_cost, 0)
    - coalesce(bon.bonus_cost,     0)
    - coalesce(sal.salary_cost,    0)
    - round(coalesce(r.revenue,    0) * 0.30)         as profit
from (
  select month from public.revenue_by_month
  union select month from public.expenses_by_month
  union select month from public.material_cost_by_month
  union select month from public.box_cost_by_month
  union select month from public.shrimp_cost_by_month
  union select month from public.ingredient_cost_by_month
  union select month from public.consumable_cost_by_month
  union select month from public.bonus_cost_by_month
  union select month from public.salary_cost_by_month
) m
left join public.revenue_by_month          r   on r.month   = m.month
left join public.expenses_by_month         x   on x.month   = m.month
left join public.material_cost_by_month    mc  on mc.month  = m.month
left join public.box_cost_by_month         bc  on bc.month  = m.month
left join public.shrimp_cost_by_month      sc  on sc.month  = m.month
left join public.ingredient_cost_by_month  ic  on ic.month  = m.month
left join public.consumable_cost_by_month  cc  on cc.month  = m.month
left join public.bonus_cost_by_month       bon on bon.month = m.month
left join public.salary_cost_by_month      sal on sal.month = m.month
order by m.month desc;
