-- Phase A: Student portal payments payload & parameterless RPC.
-- Strictly read-only, column-allowlisted (no internal notes, no receipt paths, no staff names).
-- Returns integer minor units grouped per currency (never mixes currencies).

create or replace function public._build_portal_payments_payload(
  p_student_id uuid,
  p_allow_payments boolean
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with fees as (
    select
      af.id,
      af.amount,
      af.currency,
      af.paid_on,
      u.name as university_name
    from public.application_fees af
    join public.applications a on a.id = af.application_id
    join public.universities u on u.id = a.university_id
    where af.student_id = p_student_id
      and p_allow_payments = true
    order by af.paid_on desc, af.created_at desc
  ),
  payments as (
    select
      sp.id,
      sp.amount,
      sp.currency,
      sp.received_on
    from public.student_payments sp
    where sp.student_id = p_student_id
      and p_allow_payments = true
    order by sp.received_on desc, sp.created_at desc
  ),
  currencies as (
    select currency from fees
    union
    select currency from payments
  ),
  balances as (
    select
      c.currency,
      coalesce((select sum(f.amount)::bigint from fees f where f.currency = c.currency), 0) as total_paid,
      coalesce((select sum(p.amount)::bigint from payments p where p.currency = c.currency), 0) as total_received
    from currencies c
    order by c.currency
  )
  select jsonb_build_object(
    'allowPayments', p_allow_payments,
    'balances', case
      when not p_allow_payments then '[]'::jsonb
      else coalesce((
        select jsonb_agg(jsonb_build_object(
          'currency', b.currency,
          'totalPaid', b.total_paid,
          'totalReceived', b.total_received,
          'balanceOwed', greatest(b.total_paid - b.total_received, 0)
        ) order by b.currency)
        from balances b
      ), '[]'::jsonb)
    end,
    'fees', case
      when not p_allow_payments then '[]'::jsonb
      else coalesce((
        select jsonb_agg(jsonb_build_object(
          'universityName', f.university_name,
          'amount', f.amount,
          'currency', f.currency,
          'paidOn', f.paid_on
        ) order by f.paid_on desc)
        from fees f
      ), '[]'::jsonb)
    end,
    'payments', case
      when not p_allow_payments then '[]'::jsonb
      else coalesce((
        select jsonb_agg(jsonb_build_object(
          'amount', p.amount,
          'currency', p.currency,
          'receivedOn', p.received_on
        ) order by p.received_on desc)
        from payments p
      ), '[]'::jsonb)
    end
  );
$$;

revoke all on function public._build_portal_payments_payload(uuid, boolean) from public, anon, authenticated;
grant execute on function public._build_portal_payments_payload(uuid, boolean) to service_role;

create or replace function public.portal_get_payments()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return public._build_portal_payments_payload(
    public.require_active_portal_student(false),
    public._portal_bool_setting('student_portal_allow_payments')
  );
end;
$$;

revoke all on function public.portal_get_payments() from public, anon;
grant execute on function public.portal_get_payments() to authenticated, service_role;
