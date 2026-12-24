-- =============================================
-- Factory Dashboard RPC Functions
-- Phase 4: Factory Dashboard & Role Analytics
-- Created: 2024-11-06
-- =============================================

-- Enable necessary extensions if not already enabled
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- =============================================
-- 1. get_factory_dashboard_data(factory_id UUID, user_id UUID)
-- Returns summarized dashboard data for a specific factory
-- =============================================
create or replace function public.get_factory_dashboard_data(
  factory_id uuid,
  user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
as $$
declare
  result jsonb;
  user_role text;
  has_access boolean;
begin
  -- Verify user has access to this factory
  select 
    r.role_name,
    case 
      when r.role_name = 'admin' then true
      else exists (
        select 1 
        from factory_access fa 
        where fa.user_id = get_factory_dashboard_data.user_id 
        and fa.factory_id = get_factory_dashboard_data.factory_id
      )
    end as access_granted
  into user_role, has_access
  from user_roles ur
  join roles r on ur.role_id = r.id
  where ur.user_id = get_factory_dashboard_data.user_id
  limit 1;

  if not found or not has_access then
    raise exception 'Access denied';
  end if;

  -- Get dashboard data
  select jsonb_build_object(
    'factory', (
      select jsonb_build_object(
        'id', f.id,
        'name', f.name,
        'location', f.location,
        'status', f.status
      )
      from factories f
      where f.id = get_factory_dashboard_data.factory_id
    ),
    'metrics', (
      select jsonb_build_object(
        'efficiency', coalesce(avg(efficiency), 0),
        'oee', coalesce(avg(oee), 0),
        'target_achievement', coalesce(avg(target_achievement), 0),
        'attendance_rate', coalesce(avg(attendance_rate), 0)
      )
      from factory_performance_metrics
      where factory_id = get_factory_dashboard_data.factory_id
      and date >= (current_date - interval '30 days')
    ),
    'recent_activity', (
      select jsonb_agg(
        jsonb_build_object(
          'id', ual.id,
          'user_name', u.name,
          'action', ual.action,
          'timestamp', ual.timestamp,
          'details', ual.details
        )
        order by ual.timestamp desc
        limit 10
      )
      from user_activity_log ual
      join users u on u.id = ual.user_id
      where ual.factory_id = get_factory_dashboard_data.factory_id
    ),
    'alerts', (
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'type', a.alert_type,
          'message', a.message,
          'severity', a.severity,
          'created_at', a.created_at,
          'resolved', a.resolved
        )
        where a.resolved = false
        and a.factory_id = get_factory_dashboard_data.factory_id
        order by a.created_at desc
        limit 5
      )
      from alerts a
    )
  ) into result;

  -- Log this access
  perform public.log_user_action(
    user_id,
    'view_dashboard',
    jsonb_build_object('factory_id', factory_id, 'user_role', user_role)
  );

  return result;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.get_factory_dashboard_data(uuid, uuid) to authenticated;

-- =============================================
-- 2. get_performance_trends(factory_id UUID, period TEXT, user_id UUID)
-- Returns time-series data for performance charts
-- =============================================
create or replace function public.get_performance_trends(
  factory_id uuid,
  period text default '7d',
  user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
as $$
declare
  result jsonb;
  start_date timestamptz;
  time_interval interval;
  group_by_clause text;
  has_access boolean;
begin
  -- Verify user has access to this factory
  select 
    case 
      when exists (select 1 from user_roles ur join roles r on ur.role_id = r.id where ur.user_id = get_performance_trends.user_id and r.role_name = 'admin') then true
      else exists (
        select 1 
        from factory_access fa 
        where fa.user_id = get_performance_trends.user_id 
        and fa.factory_id = get_performance_trends.factory_id
      )
    end into has_access;

  if not has_access then
    raise exception 'Access denied';
  end if;

  -- Set time range based on period parameter
  case period
    when '24h' then 
      start_date := now() - interval '24 hours';
      time_interval := interval '1 hour';
      group_by_clause := 'date_trunc(''hour'', timestamp) as time_group';
    when '7d' then
      start_date := now() - interval '7 days';
      time_interval := interval '1 day';
      group_by_clause := 'date_trunc(''day'', timestamp) as time_group';
    when '30d' then
      start_date := now() - interval '30 days';
      time_interval := interval '1 day';
      group_by_clause := 'date_trunc(''day'', timestamp) as time_group';
    when '90d' then
      start_date := now() - interval '90 days';
      time_interval := interval '1 week';
      group_by_clause := 'date_trunc(''week'', timestamp) as time_group';
    else
      start_date := now() - interval '7 days';
      time_interval := interval '1 day';
      group_by_clause := 'date_trunc(''day'', timestamp) as time_group';
  end case;

  -- Generate time series data with actual metrics
  with time_series as (
    select 
      time_bucket_gapfill(time_interval, timestamp, start_date, now()) as time_group,
      first(efficiency, timestamp) as efficiency,
      first(oee, timestamp) as oee,
      first(production_count, timestamp) as production_count,
      first(target_count, timestamp) as target_count
    from factory_metrics
    where 
      factory_id = get_performance_trends.factory_id
      and timestamp >= start_date
    group by time_group
    order by time_group
  )
  select jsonb_build_object(
    'period', period,
    'start_date', start_date,
    'end_date', now(),
    'data', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'time', time_group,
          'efficiency', efficiency,
          'oee', oee,
          'production', production_count,
          'target', target_count
        )
        order by time_group
      ),
      '[]'::jsonb
    )
  ) into result
  from time_series;

  return result;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.get_performance_trends(uuid, text, uuid) to authenticated;

-- =============================================
-- 3. get_user_activity_logs(factory_id UUID, limit_val INTEGER, offset_val INTEGER, user_id UUID)
-- Returns paginated user activity logs
-- =============================================
create or replace function public.get_user_activity_logs(
  factory_id uuid,
  limit_val integer default 20,
  offset_val integer default 0,
  user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
as $$
declare
  result jsonb;
  has_access boolean;
  total_count bigint;
begin
  -- Verify user has access to this factory
  select 
    case 
      when exists (select 1 from user_roles ur join roles r on ur.role_id = r.id where ur.user_id = get_user_activity_logs.user_id and r.role_name = 'admin') then true
      else exists (
        select 1 
        from factory_access fa 
        where fa.user_id = get_user_activity_logs.user_id 
        and fa.factory_id = get_user_activity_logs.factory_id
      )
    end into has_access;

  if not has_access then
    raise exception 'Access denied';
  end if;

  -- Get total count for pagination
  select count(*) 
  into total_count
  from user_activity_log
  where 
    (get_user_activity_logs.factory_id is null or factory_id = get_user_activity_logs.factory_id);

  -- Get paginated results
  select jsonb_build_object(
    'total', total_count,
    'limit', limit_val,
    'offset', offset_val,
    'data', (
      select coalesce(jsonb_agg(
        jsonb_build_object(
          'id', ual.id,
          'user_id', ual.user_id,
          'user_name', u.name,
          'user_email', u.email,
          'action', ual.action,
          'timestamp', ual.timestamp,
          'ip_address', ual.ip_address,
          'user_agent', ual.user_agent,
          'details', ual.details,
          'factory_id', ual.factory_id,
          'factory_name', f.name
        )
        order by ual.timestamp desc
      ), '[]'::jsonb)
      from user_activity_log ual
      left join users u on u.id = ual.user_id
      left join factories f on f.id = ual.factory_id
      where (get_user_activity_logs.factory_id is null or ual.factory_id = get_user_activity_logs.factory_id)
      order by ual.timestamp desc
      limit limit_val
      offset offset_val
    )
  ) into result;

  return result;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.get_user_activity_logs(uuid, integer, integer, uuid) to authenticated;

-- =============================================
-- 4. log_user_action (already created in schema, but adding documentation here)
-- =============================================
comment on function public.log_user_action is 
'Logs a user action to the activity log.

Parameters:
- user_id: The ID of the user performing the action
- action: The type of action performed (e.g., "login", "create_user", "update_order")
- details: JSON object containing additional context about the action
- factory_id: Optional factory ID if the action is related to a specific factory
- ip_address: Optional IP address of the user
- user_agent: Optional user agent string

Example usage:
  select log_user_action(
    ''123e4567-e89b-12d3-a456-426614174000''::uuid,
    ''login'',
    ''{"method": "email", "status": "success"}''::jsonb,
    null,
    ''192.168.1.1'',
    ''Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36''
  );
';

-- =============================================
-- 5. refresh_factory_metrics()
-- Updates the factory_metrics_daily table with the latest data
-- =============================================
create or replace function public.refresh_factory_metrics()
returns void
language plpgsql
as $$
begin
  -- Delete existing metrics for today
  delete from factory_metrics_daily
  where date = current_date;
  
  -- Insert fresh metrics
  insert into factory_metrics_daily (
    factory_id,
    date,
    production_count,
    target_count,
    efficiency,
    oee,
    attendance_count,
    total_employees,
    defect_count,
    total_units
  )
  select 
    p.factory_id,
    current_date,
    count(distinct p.id) as production_count,
    f.daily_target as target_count,
    (count(distinct p.id)::float / nullif(f.daily_target, 0)) * 100 as efficiency,
    -- Simplified OEE calculation (Availability * Performance * Quality)
    (
      (count(distinct p.id)::float / nullif(f.daily_target, 0)) * -- Performance
      (select count(distinct user_id)::float / nullif(count(distinct u.id), 0) 
       from users u 
       where u.factory_id = p.factory_id) * -- Availability
      (1 - (count(case when p.status = 'defective' then 1 end)::float / nullif(count(p.id), 0))) -- Quality
    ) * 100 as oee,
    (select count(distinct a.user_id) 
     from attendance a 
     where a.factory_id = p.factory_id 
     and a.date = current_date 
     and a.status = 'present') as attendance_count,
    (select count(*) from users u where u.factory_id = p.factory_id) as total_employees,
    count(case when p.status = 'defective' then 1 end) as defect_count,
    count(p.id) as total_units
  from 
    production p
    join factories f on f.id = p.factory_id
  where 
    p.created_at >= current_date
    and p.created_at < current_date + interval '1 day'
  group by 
    p.factory_id, f.daily_target;
    
  -- Update factory_performance_metrics view (materialized view refresh would go here if using them)
  -- This is a no-op as the view is already up-to-date
end;
$$;

-- Grant execute permission to postgres (for scheduled jobs)
grant execute on function public.refresh_factory_metrics() to postgres;

-- =============================================
-- 6. Schedule the metrics refresh (using pg_cron if available)
-- =============================================
-- Uncomment and modify if pg_cron is installed
/*
select cron.schedule(
  'refresh-factory-metrics',
  '0 23 * * *',  -- Run daily at 23:00
  'select public.refresh_factory_metrics();'
);
*/

-- =============================================
-- 7. Helper function to check factory access
-- =============================================
create or replace function public.check_factory_access(
  user_id uuid,
  factory_id uuid default null
)
returns boolean
language plpgsql
security definer
as $$
begin
  -- Admins have access to all factories
  if exists (
    select 1 
    from user_roles ur 
    join roles r on ur.role_id = r.id 
    where ur.user_id = check_factory_access.user_id 
    and r.role_name = 'admin'
  ) then
    return true;
  end if;
  
  -- If no specific factory is requested, check if user has any factory access
  if factory_id is null then
    return exists (
      select 1 
      from factory_access 
      where user_id = check_factory_access.user_id
      limit 1
    );
  end if;
  
  -- Check access to specific factory
  return exists (
    select 1 
    from factory_access 
    where user_id = check_factory_access.user_id
    and factory_id = check_factory_access.factory_id
  );
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.check_factory_access(uuid, uuid) to authenticated;

-- =============================================
-- 8. Get user's accessible factories
-- =============================================
create or replace function public.get_user_factories(
  user_id uuid default auth.uid()
)
returns jsonb
language plpgsql
security definer
as $$
begin
  -- For admins, return all active factories
  if exists (
    select 1 
    from user_roles ur 
    join roles r on ur.role_id = r.id 
    where ur.user_id = get_user_factories.user_id 
    and r.role_name = 'admin'
  ) then
    return (
      select jsonb_agg(
        jsonb_build_object(
          'id', f.id,
          'name', f.name,
          'code', f.code,
          'location', f.location,
          'status', f.status,
          'is_default', false
        )
        order by f.name
      )
      from factories f
      where f.status = 'active'
    );
  end if;
  
  -- For non-admins, return only accessible factories
  return (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', f.id,
          'name', f.name,
          'code', f.code,
          'location', f.location,
          'status', f.status,
          'is_default', fa.is_default
        )
        order by f.name
      ),
      '[]'::jsonb
    )
    from factory_access fa
    join factories f on f.id = fa.factory_id
    where fa.user_id = get_user_factories.user_id
    and f.status = 'active'
  );
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.get_user_factories(uuid) to authenticated;

-- =============================================
-- 9. Set default factory for user
-- =============================================
create or replace function public.set_default_factory(
  factory_id uuid,
  user_id uuid default auth.uid()
)
returns void
language plpgsql
security definer
as $$
begin
  -- First, clear any existing default
  update factory_access
  set is_default = false
  where user_id = set_default_factory.user_id;
  
  -- Set the new default
  update factory_access
  set is_default = true
  where user_id = set_default_factory.user_id
  and factory_id = set_default_factory.factory_id;
  
  -- If no rows were updated, the user might not have access
  if not found then
    raise exception 'Factory not found or access denied';
  end if;
  
  -- Log this action
  perform public.log_user_action(
    set_default_factory.user_id,
    'set_default_factory',
    jsonb_build_object('factory_id', set_default_factory.factory_id)
  );
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.set_default_factory(uuid, uuid) to authenticated;
