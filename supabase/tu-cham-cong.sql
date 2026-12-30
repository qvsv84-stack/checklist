-- TỰ CHẤM CÔNG: chạy một lần trong SQL Editor của dự án Supabase tumjcsaexddioecwjolp.
-- Chạy lại nhiều lần cũng không sao, lịch đã đặt vẫn giữ nguyên.
--
-- Mỗi phút pg_cron gọi auto_checkin_run(). Đến giờ, hàm này chấm công bằng chính
-- rpc_admin_set_check mà nút "Check" trong Quản trị đang dùng, với quyền của tienloi,
-- nên điểm, giờ và lịch sử được ghi như khi tienloi tự bấm.

begin;

create extension if not exists pg_cron with schema pg_catalog;

create table if not exists public.auto_checkin_schedules (
  id         bigint generated always as identity primary key,
  names      text[] not null check (cardinality(names) between 1 and 200),
  run_time   time not null,
  dates      date[],                          -- null = mỗi ngày
  active     boolean not null default true,
  updated_at timestamptz not null default now(),
  check (dates is null or cardinality(dates) between 1 and 366)
);

create table if not exists public.auto_checkin_runs (
  schedule_id bigint not null references public.auto_checkin_schedules(id) on delete cascade,
  run_date    date not null,
  name        text not null,
  status      text not null check (status in ('done', 'already', 'off', 'error')),
  detail      text,
  ran_at      timestamptz not null default now(),
  primary key (schedule_id, run_date, name)
);
create index if not exists auto_checkin_runs_ran_at_idx on public.auto_checkin_runs (ran_at);

-- Mỗi giờ làm mới chỉ xoá checklist đúng một lần trong ngày
create table if not exists public.auto_checkin_resets (
  run_date   date not null,
  reset_time time not null,
  primary key (run_date, reset_time)
);

-- Không có policy nào: chỉ đọc ghi được qua các hàm bên dưới
alter table public.auto_checkin_schedules enable row level security;
alter table public.auto_checkin_runs enable row level security;
alter table public.auto_checkin_resets enable row level security;
revoke all on public.auto_checkin_schedules, public.auto_checkin_runs, public.auto_checkin_resets from public, anon, authenticated;

-- Chỉ tài khoản tienloi
create or replace function public.auto_checkin_assert_owner() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and lower(u.email) = 'tienloi@daomeo.local'
  ) then
    raise exception 'Bạn không có quyền dùng tự chấm công' using errcode = '42501';
  end if;
end $$;

create or replace function public.rpc_auto_checkin_list() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.auto_checkin_assert_owner();
  return jsonb_build_object('ok', true, 'data', jsonb_build_object(
    'schedules', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'names', s.names, 'time', to_char(s.run_time, 'HH24:MI'),
        'dates', s.dates, 'active', s.active) order by s.run_time, s.id)
      from public.auto_checkin_schedules s), '[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'name', r.name, 'status', r.status, 'detail', r.detail,
        'at', to_char(r.ran_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM')) order by r.ran_at desc, r.name)
      from (select * from public.auto_checkin_runs order by ran_at desc, name limit 30) r), '[]'::jsonb)
  ));
end $$;

-- p_id null = thêm mới; p_dates null = mỗi ngày
create or replace function public.rpc_auto_checkin_save(p_id bigint, p_names text[], p_time text, p_dates date[])
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_names text[];
  v_dates date[];
  v_id bigint := p_id;
begin
  perform public.auto_checkin_assert_owner();
  select array_agg(distinct btrim(n)) into v_names from unnest(p_names) n where btrim(n) <> '';
  if v_names is null then return jsonb_build_object('ok', false, 'error', 'Chưa chọn người nào'); end if;
  if p_time is null or p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    return jsonb_build_object('ok', false, 'error', 'Giờ không hợp lệ');
  end if;
  if p_dates is not null then
    select array_agg(distinct d order by d) into v_dates from unnest(p_dates) d where d is not null;
    if v_dates is null then return jsonb_build_object('ok', false, 'error', 'Chưa chọn ngày nào'); end if;
  end if;

  if v_id is null then
    insert into public.auto_checkin_schedules (names, run_time, dates)
    values (v_names, p_time::time, v_dates) returning id into v_id;
  else
    update public.auto_checkin_schedules
    set names = v_names, run_time = p_time::time, dates = v_dates, updated_at = now()
    where id = v_id;
    if not found then return jsonb_build_object('ok', false, 'error', 'Lịch này không còn nữa'); end if;
  end if;
  return jsonb_build_object('ok', true, 'data', jsonb_build_object('id', v_id));
end $$;

create or replace function public.rpc_auto_checkin_toggle(p_id bigint, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.auto_checkin_assert_owner();
  update public.auto_checkin_schedules set active = p_active, updated_at = now() where id = p_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'Lịch này không còn nữa'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.rpc_auto_checkin_delete(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.auto_checkin_assert_owner();
  delete from public.auto_checkin_schedules where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- search_path có public vì các hàm có sẵn được gọi bên trong có thể ghi tên bảng không kèm schema
create or replace function public.auto_checkin_reset_time() returns time
language plpgsql stable security definer set search_path = public, extensions, pg_temp as $$
declare
  v_res jsonb := to_jsonb(public.rpc_get_settings());
begin
  return coalesce(v_res -> 'data' ->> 'resetTime', v_res ->> 'resetTime', '00:00')::time;
end $$;

-- Làm mới checklist. Máy chủ và mọi máy admin đang mở app đều gọi hàm này,
-- ai tới trước thì làm, các lần sau không xoá gì nữa. Quyền admin do rpc_reset_now kiểm tra.
create or replace function public.rpc_reset_once(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_now   timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today date := v_now::date;
  v_reset time := public.auto_checkin_reset_time();
  v_res   jsonb;
begin
  -- Máy có đồng hồ sai gọi tới ngoài giờ làm mới thì bỏ qua
  if v_now < v_today + v_reset or v_now >= v_today + v_reset + interval '2 minutes' then
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('skipped', true));
  end if;
  insert into public.auto_checkin_resets (run_date, reset_time) values (v_today, v_reset) on conflict do nothing;
  if not found then
    return jsonb_build_object('ok', true, 'data', jsonb_build_object('skipped', true));
  end if;
  v_res := to_jsonb(public.rpc_reset_now(p_token => p_token));
  -- Báo lỗi để dòng đánh dấu ở trên được huỷ theo
  if v_res ->> 'ok' = 'false' then raise exception '%', coalesce(v_res ->> 'error', 'Không làm mới được'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.auto_checkin_run() returns void
language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  v_now   timestamp := now() at time zone 'Asia/Ho_Chi_Minh';
  v_today date := v_now::date;
  v_owner auth.users%rowtype;
  v_reset time;
  v_renew boolean;
  v_job   record;
  v_data  jsonb;
  v_res   jsonb;
  v_pos   int;
  v_status text;
  v_detail text;
begin
  if not pg_try_advisory_xact_lock(hashtext('auto_checkin_run')) then return; end if;

  if v_owner.id is null then
    select * into v_owner from auth.users where lower(email) = 'tienloi@daomeo.local';
    if v_owner.id is null then raise exception 'Không thấy tài khoản tienloi'; end if;
    perform set_config('request.jwt.claim.sub', v_owner.id::text, true);
    perform set_config('request.jwt.claims', jsonb_build_object(
      'sub', v_owner.id, 'role', 'authenticated', 'email', v_owner.email,
      'app_metadata', v_owner.raw_app_meta_data, 'user_metadata', v_owner.raw_user_meta_data)::text, true);
  end if;

  -- Làm mới trước, chấm sau, trong cùng một lượt: lịch 00:00 được ghi đúng 00:00
  v_reset := public.auto_checkin_reset_time();
  begin
    perform public.rpc_reset_once('ROLE_ADMIN');
  exception when others then
    raise warning 'Tự làm mới checklist lỗi: %', sqlerrm;
  end;

  -- Dự phòng: nếu checklist vẫn bị xoá trong 5 phút đầu (tab app bản cũ) thì chấm lại
  v_renew := v_now >= v_today + v_reset and v_now < v_today + v_reset + interval '5 minutes';

  for v_job in
    select s.id, n.name
    from public.auto_checkin_schedules s cross join lateral unnest(s.names) as n(name)
    where s.active
      and (s.dates is null or v_today = any (s.dates))
      -- Trễ thì chạy bù tối đa 30 phút
      and v_now >= v_today + s.run_time
      and v_now < v_today + s.run_time + interval '30 minutes'
      -- Lịch vừa đặt hoặc vừa bật lại sau giờ chạy thì đợi lần kế tiếp
      and date_trunc('minute', s.updated_at at time zone 'Asia/Ho_Chi_Minh') <= v_today + s.run_time
      and not exists (
        select 1 from public.auto_checkin_runs r
        where r.schedule_id = s.id and r.run_date = v_today and r.name = n.name and r.status <> 'error'
          and not (v_renew and s.run_time >= v_reset))
    order by s.run_time, s.id, n.name
  loop
    v_status := null; v_detail := null;
    begin
      v_data := to_jsonb(public.rpc_get_data());
      select t.ord - 1 into v_pos
      from jsonb_array_elements_text(v_data -> 'names') with ordinality as t(name, ord)
      where btrim(t.name) = v_job.name limit 1;

      if v_pos is null then
        v_status := 'error'; v_detail := 'Không còn trong danh sách checklist';
      elsif v_data -> 'checks' -> v_pos = 'true'::jsonb then
        v_status := 'already';
      elsif exists (
        select 1
        from jsonb_array_elements(to_jsonb(public.rpc_get_attendance(p_month => extract(month from v_today)::int)) -> 'employees') e
        where btrim(e ->> 'name') = v_job.name
          and upper(btrim(e -> 'days' ->> extract(day from v_today)::int::text)) in ('P', 'O', 'X')
      ) then
        v_status := 'off';
      else
        v_res := to_jsonb(public.rpc_admin_set_check(p_token => 'ROLE_ADMIN', p_name => v_job.name, p_checked => true));
        if v_res ->> 'ok' = 'false' then
          v_status := 'error'; v_detail := coalesce(v_res ->> 'error', 'Máy chủ từ chối');
        else
          v_status := 'done';
        end if;
      end if;
    exception when others then
      v_status := 'error'; v_detail := sqlerrm;
    end;

    insert into public.auto_checkin_runs (schedule_id, run_date, name, status, detail)
    values (v_job.id, v_today, v_job.name, v_status, left(v_detail, 300))
    on conflict (schedule_id, run_date, name)
    do update set status = excluded.status, detail = excluded.detail, ran_at = now()
    -- Xem lại mà vẫn còn dấu chấm thì giữ nguyên nhật ký
    where not (auto_checkin_runs.status = 'done' and excluded.status = 'already');
  end loop;
end $$;

-- Supabase tự cấp quyền gọi hàm mới cho anon và authenticated, nên phải thu lại
revoke execute on function
  public.auto_checkin_assert_owner(), public.auto_checkin_run(), public.auto_checkin_reset_time(),
  public.rpc_reset_once(text),
  public.rpc_auto_checkin_list(), public.rpc_auto_checkin_save(bigint, text[], text, date[]),
  public.rpc_auto_checkin_toggle(bigint, boolean), public.rpc_auto_checkin_delete(bigint)
from public, anon, authenticated;
grant execute on function
  public.rpc_reset_once(text),
  public.rpc_auto_checkin_list(), public.rpc_auto_checkin_save(bigint, text[], text, date[]),
  public.rpc_auto_checkin_toggle(bigint, boolean), public.rpc_auto_checkin_delete(bigint)
to authenticated;

select cron.schedule('tu-cham-cong', '* * * * *', 'select public.auto_checkin_run()');
select cron.schedule('tu-cham-cong-don-dep', '17 20 * * *', $$
  delete from public.auto_checkin_resets where run_date < current_date - 7;
  delete from public.auto_checkin_runs where ran_at < now() - interval '90 days';
  delete from cron.job_run_details where end_time < now() - interval '2 days'
    and jobid in (select jobid from cron.job where jobname like 'tu-cham-cong%');
$$);

notify pgrst, 'reload schema';
commit;
