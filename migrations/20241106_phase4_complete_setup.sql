-- =============================================
-- Phase 4: Factory Dashboard - Complete Setup
-- Creates all required tables, views, and functions
-- =============================================

-- Enable necessary extensions
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- =============================================
-- 1. Create required tables if they don't exist
-- =============================================

-- User activity log table
create table if not exists public.user_activity_log (
    id uuid primary key default uuid_generate_v4(),
    user_id uuid references auth.users(id) on delete cascade,
    action text not null,
    timestamp timestamptz not null default now(),
    ip_address inet,
    user_agent text,
    details jsonb,
    factory_id uuid references public.factories(id) on delete set null
);

-- Daily factory metrics table
create table if not exists public.factory_metrics_daily (
    id uuid primary key default uuid_generate_v4(),
    factory_id uuid not null references public.factories(id) on delete cascade,
    date date not null,
    production_count integer not null default 0,
    target_count integer not null default 0,
    efficiency numeric(5,2) not null default 0,
    oee numeric(5,2) not null default 0,
    attendance_count integer not null default 0,
    total_employees integer not null default 0,
    defect_count integer not null default 0,
    total_units integer not null default 0,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique(factory_id, date)
);

-- =============================================
-- 2. Create required views
-- =============================================

-- Factory performance metrics view
create or replace view public.factory_performance_metrics as
select 
    f.id as factory_id,
    f.name as factory_name,
    fmd.date,
    fmd.production_count,
    fmd.target_count,
    fmd.efficiency,
    fmd.oee,
    fmd.attendance_count,
    fmd.total_employees,
    case 
        when fmd.total_employees > 0 
        then round((fmd.attendance_count::numeric / fmd.total_employees) * 100, 2)
        else 0 
    end as attendance_rate,
    case 
        when fmd.total_units > 0 
        then round((fmd.defect_count::numeric / fmd.total_units) * 100, 2)
        else 0 
    end as defect_rate
from 
    factories f
    left join factory_metrics_daily fmd on f.id = fmd.factory_id
where 
    f.status = 'active';

-- Factory dashboard view
create or replace view public.factory_dashboard_view as
select 
    f.id as factory_id,
    f.name as factory_name,
    f.location,
    f.status as factory_status,
    -- Current day metrics
    (
        select jsonb_build_object(
            'production', fmd.production_count,
            'target', fmd.target_count,
            'efficiency', fmd.efficiency,
            'oee', fmd.oee,
            'attendance', fmd.attendance_count,
            'total_employees', fmd.total_employees,
            'defect_rate', fmd.defect_rate
        )
        from factory_metrics_daily fmd
        where fmd.factory_id = f.id
        and fmd.date = current_date
        limit 1
    ) as current_metrics,
    -- Previous day metrics for comparison
    (
        select jsonb_build_object(
            'production', fmd.production_count,
            'target', fmd.target_count,
            'efficiency', fmd.efficiency,
            'oee', fmd.oee
        )
        from factory_metrics_daily fmd
        where fmd.factory_id = f.id
        and fmd.date = current_date - interval '1 day'
        limit 1
    ) as previous_metrics,
    -- This week's metrics
    (
        select jsonb_build_object(
            'production', sum(fmd.production_count),
            'target', sum(fmd.target_count),
            'avg_efficiency', round(avg(fmd.efficiency), 2),
            'avg_oee', round(avg(fmd.oee), 2)
        )
        from factory_metrics_daily fmd
        where fmd.factory_id = f.id
        and fmd.date >= date_trunc('week', current_date)
        and fmd.date <= current_date
    ) as weekly_metrics,
    -- This month's metrics
    (
        select jsonb_build_object(
            'production', sum(fmd.production_count),
            'target', sum(fmd.target_count),
            'avg_efficiency', round(avg(fmd.efficiency), 2),
            'avg_oee', round(avg(fmd.oee), 2),
            'avg_attendance', round(avg(
                case 
                    when fmd.total_employees > 0 
                    then (fmd.attendance_count::numeric / fmd.total_employees) * 100 
                    else 0 
                end
            ), 2)
        )
        from factory_metrics_daily fmd
        where fmd.factory_id = f.id
        and fmd.date >= date_trunc('month', current_date)
        and fmd.date <= current_date
    ) as monthly_metrics
from 
    factories f
where 
    f.status = 'active';

-- =============================================
-- 3. Create RPC functions
-- =============================================

-- Log user action function
create or replace function public.log_user_action(
    user_id uuid,
    action text,
    details jsonb default null,
    factory_id uuid default null,
    ip_address inet default null,
    user_agent text default null
)
returns uuid
language plpgsql
security definer
as $$
declare
    log_id uuid;
begin
    insert into public.user_activity_log (
        user_id, 
        action, 
        details, 
        factory_id, 
        ip_address, 
        user_agent
    )
    values (
        log_user_action.user_id,
        log_user_action.action,
        log_user_action.details,
        log_user_action.factory_id,
        log_user_action.ip_address,
        log_user_action.user_agent
    )
    returning id into log_id;
    
    return log_id;
end;
$$;

-- Get factory dashboard data
create or replace function public.get_factory_dashboard_data(
    factory_id uuid default null,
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
            when factory_id is null then true  -- Allow null factory_id for admins
            else exists (
                select 1 
                from factory_access fa 
                where fa.user_id = get_factory_dashboard_data.user_id 
                and (get_factory_dashboard_data.factory_id is null or fa.factory_id = get_factory_dashboard_data.factory_id)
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

    -- If factory_id is not provided, get the first accessible factory for non-admins
    if factory_id is null and user_role != 'admin' then
        select fa.factory_id into factory_id
        from factory_access fa
        where fa.user_id = get_factory_dashboard_data.user_id
        order by fa.is_default desc, fa.created_at
        limit 1;
        
        if not found then
            raise exception 'No factory access found for user';
        end if;
    end if;

    -- Get dashboard data
    select jsonb_build_object(
        'factory', (
            select jsonb_build_object(
                'id', f.id,
                'name', f.name,
                'location', f.location,
                'status', f.status,
                'daily_target', f.daily_target
            )
            from factories f
            where f.id = get_factory_dashboard_data.factory_id
            or (get_factory_dashboard_data.factory_id is null and user_role = 'admin')
            limit 1
        ),
        'metrics', (
            select jsonb_build_object(
                'current', fdv.current_metrics,
                'previous', fdv.previous_metrics,
                'weekly', fdv.weekly_metrics,
                'monthly', fdv.monthly_metrics
            )
            from factory_dashboard_view fdv
            where fdv.factory_id = get_factory_dashboard_data.factory_id
            or (get_factory_dashboard_data.factory_id is null and user_role = 'admin')
            limit 1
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
            where (get_factory_dashboard_data.factory_id is null and user_role = 'admin')
               or ual.factory_id = get_factory_dashboard_data.factory_id
        )
    ) into result;

    -- Log this access
    perform public.log_user_action(
        user_id,
        'view_dashboard',
        jsonb_build_object(
            'factory_id', factory_id,
            'user_role', user_role
        )
    );

    return result;
end;
$$;

-- Get performance trends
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
    execute format('
        select jsonb_build_object(
            ''period'', %L,
            ''start_date'', %L,
            ''end_date'', now(),
            ''data'', coalesce(
                jsonb_agg(
                    jsonb_build_object(
                        ''time'', time_group,
                        ''efficiency'', efficiency,
                        ''oee'', oee,
                        ''production'', production_count,
                        ''target'', target_count
                    )
                    order by time_group
                ),
                ''[]''::jsonb
            )
        )
        from (
            select 
                time_bucket_gapfill(
                    %L, 
                    timestamp, 
                    %L::timestamptz, 
                    now()
                ) as time_group,
                first(efficiency, timestamp) as efficiency,
                first(oee, timestamp) as oee,
                first(production_count, timestamp) as production_count,
                first(target_count, timestamp) as target_count
            from 
                factory_metrics
            where 
                factory_id = %L
                and timestamp >= %L::timestamptz
            group by 
                time_group
            order by 
                time_group
        ) t',
        period,
        start_date,
        time_interval,
        start_date,
        factory_id,
        start_date
    ) into result;

    return result;
end;
$$;

-- Get user activity logs
create or replace function public.get_user_activity_logs(
    factory_id uuid default null,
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
    user_role text;
begin
    -- Get user role
    select r.role_name into user_role
    from user_roles ur
    join roles r on ur.role_id = r.id
    where ur.user_id = get_user_activity_logs.user_id
    limit 1;

    -- Verify user has access
    if user_role = 'admin' then
        has_access := true;
    else
        -- For non-admins, factory_id must be provided and user must have access
        if factory_id is null then
            raise exception 'Factory ID is required for non-admin users';
        end if;
        
        select exists (
            select 1 
            from factory_access 
            where user_id = get_user_activity_logs.user_id
            and (get_user_activity_logs.factory_id is null or factory_id = get_user_activity_logs.factory_id)
        ) into has_access;
    end if;

    if not has_access then
        raise exception 'Access denied';
    end if;

    -- Get total count for pagination
    select count(*) 
    into total_count
    from user_activity_log ual
    where (get_user_activity_logs.factory_id is null or ual.factory_id = get_user_activity_logs.factory_id);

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

-- =============================================
-- 4. Grant permissions
-- =============================================

alter table user_activity_log enable row level security;
alter table factory_metrics_daily enable row level security;

-- Grant execute permissions
grant execute on function public.log_user_action(uuid, text, jsonb, uuid, inet, text) to authenticated;
grant execute on function public.get_factory_dashboard_data(uuid, uuid) to authenticated;
grant execute on function public.get_performance_trends(uuid, text, uuid) to authenticated;
grant execute on function public.get_user_activity_logs(uuid, integer, integer, uuid) to authenticated;

-- =============================================
-- 5. Create RLS policies
-- =============================================

-- User activity log policies
create policy "Users can view their own activity"
on public.user_activity_log for select
to authenticated
using (auth.uid() = user_id);

create policy "Admins can view all activity"
on public.user_activity_log for select
to authenticated
using (exists (
    select 1 
    from user_roles ur 
    join roles r on ur.role_id = r.id 
    where ur.user_id = auth.uid() 
    and r.role_name = 'admin'
));

create policy "Managers can view their factory's activity"
on public.user_activity_log for select
to authenticated
using (exists (
    select 1 
    from factory_access fa
    where fa.user_id = auth.uid()
    and fa.factory_id = user_activity_log.factory_id
));

-- Factory metrics policies
create policy "Admins can view all metrics"
on public.factory_metrics_daily for select
to authenticated
using (exists (
    select 1 
    from user_roles ur 
    join roles r on ur.role_id = r.id 
    where ur.user_id = auth.uid() 
    and r.role_name = 'admin'
));

create policy "Users can view metrics for their factories"
on public.factory_metrics_daily for select
to authenticated
using (exists (
    select 1 
    from factory_access fa
    where fa.user_id = auth.uid()
    and fa.factory_id = factory_metrics_daily.factory_id
));

-- =============================================
-- 6. Create helper functions
-- =============================================

-- Check if user has access to a factory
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

-- Get user's accessible factories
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

-- Set default factory for user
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

-- Grant execute permissions for helper functions
grant execute on function public.check_factory_access(uuid, uuid) to authenticated;
grant execute on function public.get_user_factories(uuid) to authenticated;
grant execute on function public.set_default_factory(uuid, uuid) to authenticated;

-- =============================================
-- 7. Create refresh function for metrics
-- =============================================

create or replace function public.refresh_factory_metrics()
returns void
language plpgsql
as $$
begin
    -- Delete existing metrics for today
    delete from factory_metrics_daily
    where date = current_date;
    
    -- Insert fresh metrics for all factories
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
        f.id as factory_id,
        current_date as date,
        -- Production count (adjust based on your schema)
        (select count(*) 
         from production p 
         where p.factory_id = f.id 
         and p.created_at >= current_date 
         and p.created_at < current_date + interval '1 day') as production_count,
        
        -- Target count (from factory settings or another source)
        f.daily_target as target_count,
        
        -- Efficiency calculation (production / target * 100)
        case 
            when f.daily_target > 0 then 
                (select (count(*)::float / f.daily_target) * 100 
                 from production p 
                 where p.factory_id = f.id 
                 and p.created_at >= current_date 
                 and p.created_at < current_date + interval '1 day')
            else 0 
        end as efficiency,
        
        -- OEE (simplified calculation - adjust as needed)
        case 
            when f.daily_target > 0 then 
                (select (count(*)::float / f.daily_target) * 100 
                 from production p 
                 where p.factory_id = f.id 
                 and p.status = 'completed'
                 and p.created_at >= current_date 
                 and p.created_at < current_date + interval '1 day')
            else 0 
        end as oee,
        
        -- Attendance count
        (select count(distinct a.user_id)
         from attendance a
         where a.factory_id = f.id
         and a.date = current_date
         and a.status = 'present') as attendance_count,
         
        -- Total employees
        (select count(*)
         from users u
         where u.factory_id = f.id
         and u.status = 'active') as total_employees,
         
        -- Defect count
        (select count(*)
         from production p
         where p.factory_id = f.id
         and p.status = 'defective'
         and p.created_at >= current_date 
         and p.created_at < current_date + interval '1 day') as defect_count,
         
        -- Total units produced
        (select count(*)
         from production p
         where p.factory_id = f.id
         and p.created_at >= current_date 
         and p.created_at < current_date + interval '1 day') as total_units
    from 
        factories f
    where 
        f.status = 'active';
end;
$$;

-- Grant execute permission to postgres (for scheduled jobs)
grant execute on function public.refresh_factory_metrics() to postgres;

-- =============================================
-- 8. Create sample data (for testing)
-- =============================================
-- Uncomment and run this section in a development environment only
/*
do $$
declare
    factory1_id uuid;
    factory2_id uuid;
    user1_id uuid;
    user2_id uuid;
    admin_role_id uuid;
    manager_role_id uuid;
begin
    -- Insert roles if they don't exist
    insert into roles (role_name, description)
    values 
        ('admin', 'Administrator with full access'),
        ('manager', 'Factory manager with limited access'),
        ('supervisor', 'Supervisor with view-only access')
    on conflict do nothing;
    
    -- Get role IDs
    select id into admin_role_id from roles where role_name = 'admin';
    select id into manager_role_id from roles where role_name = 'manager';
    
    -- Insert test factories
    insert into factories (name, code, location, status, daily_target)
    values 
        ('Main Factory', 'MF-001', 'New York', 'active', 1000),
        ('Secondary Plant', 'SP-002', 'Chicago', 'active', 750)
    returning id into factory1_id;
    
    -- Get the second factory ID
    select id into factory2_id from factories where code = 'SP-002';
    
    -- Insert test users (assuming auth.users is handled by Supabase Auth)
    -- These are just placeholder values - in production, users would be created via auth.signup
    insert into users (id, email, name, status)
    values 
        ('11111111-1111-1111-1111-111111111111', 'admin@example.com', 'Admin User', 'active'),
        ('22222222-2222-2222-2222-222222222222', 'manager1@example.com', 'Factory Manager', 'active')
    on conflict do nothing;
    
    -- Assign roles to users
    insert into user_roles (user_id, role_id)
    values 
        ('11111111-1111-1111-1111-111111111111', admin_role_id),
        ('22222222-2222-2222-2222-222222222222', manager_role_id)
    on conflict do nothing;
    
    -- Grant factory access
    insert into factory_access (user_id, factory_id, is_default)
    values 
        ('11111111-1111-1111-1111-111111111111', factory1_id, true),
        ('11111111-1111-1111-1111-111111111111', factory2_id, false),
        ('22222222-2222-2222-2222-222222222222', factory1_id, true)
    on conflict do nothing;
    
    -- Log some sample activities
    perform public.log_user_action(
        '11111111-1111-1111-1111-111111111111',
        'login',
        '{"ip": "192.168.1.1", "user_agent": "Mozilla/5.0"}',
        factory1_id
    );
    
    perform public.log_user_action(
        '22222222-2222-2222-2222-222222222222',
        'view_dashboard',
        '{"section": "production"}',
        factory1_id
    );
    
    -- Generate some sample metrics
    perform public.refresh_factory_metrics();
end $$;
*/

-- =============================================
-- 9. Create indexes for better performance
-- =============================================

create index if not exists idx_user_activity_log_user_id on public.user_activity_log(user_id);
create index if not exists idx_user_activity_log_factory_id on public.user_activity_log(factory_id);
create index if not exists idx_user_activity_log_timestamp on public.user_activity_log(timestamp);
create index if not exists idx_factory_metrics_daily_factory_id on public.factory_metrics_daily(factory_id);
create index if not exists idx_factory_metrics_daily_date on public.factory_metrics_daily(date);

-- =============================================
-- 10. Create a function to test the setup
-- =============================================

create or replace function public.test_factory_dashboard_setup()
returns jsonb
language plpgsql
as $$
declare
    result jsonb;
    test_user_id uuid := '11111111-1111-1111-1111-111111111111';
    factory_id uuid;egin
    -- Get a factory ID for testing
    select id into factory_id from factories limit 1;
    
    if factory_id is null then
        return jsonb_build_object(
            'status', 'error',
            'message', 'No factories found. Please run the sample data script first.'
        );
    end if;
    
    -- Test get_factory_dashboard_data
    select public.get_factory_dashboard_data(factory_id, test_user_id) into result;
    
    -- Add test results
    result := jsonb_build_object(
        'status', 'success',
        'tests', jsonb_build_array(
            jsonb_build_object(
                'test', 'get_factory_dashboard_data',
                'status', case when result is not null then 'passed' else 'failed' end,
                'result', result
            ),
            jsonb_build_object(
                'test', 'get_performance_trends',
                'status', 'pending',
                'result', 'Run this function after adding production data'
            ),
            jsonb_build_object(
                'test', 'get_user_activity_logs',
                'status', 'pending',
                'result', 'Run this function after generating some user activity'
            )
        )
    );
    
    return result;
exception when others then
    return jsonb_build_object(
        'status', 'error',
        'message', SQLERRM,
        'detail', SQLSTATE
    );
end;
$$;

-- Grant execute permission to postgres
grant execute on function public.test_factory_dashboard_setup() to postgres;

-- =============================================
-- 11. Create a function to generate test data
-- =============================================

create or replace function public.generate_test_metrics(days integer default 30)
returns void
language plpgsql
as $$
declare
    factory_record record;
    current_date_val date;
    i integer;
    production_count integer;
    target_count integer;
    attendance_count integer;
    total_employees integer;
    defect_count integer;
begin
    -- Loop through all active factories
    for factory_record in select id, daily_target from factories where status = 'active' loop
        -- Get total employees for this factory
        select count(*) into total_employees
        from users 
        where factory_id = factory_record.id 
        and status = 'active';
        
        if total_employees = 0 then
            total_employees := 10; -- Default value if no users found
        end if;
        
        -- Generate data for each day
        for i in 0..days-1 loop
            current_date_val := current_date - (days - i - 1);
            
            -- Skip weekends (optional)
            if extract(dow from current_date_val) in (0, 6) then
                continue;
            end if;
            
            -- Generate random but realistic metrics
            target_count := factory_record.daily_target;
            production_count := floor(random() * (target_count * 1.2 - target_count * 0.8 + 1) + target_count * 0.8)::integer;
            attendance_count := floor(total_employees * (0.85 + random() * 0.1))::integer; -- 85-95% attendance
            defect_count := floor(production_count * (0.01 + random() * 0.03))::integer; -- 1-4% defect rate
            
            -- Calculate efficiency and OEE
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
            ) values (
                factory_record.id,
                current_date_val,
                production_count,
                target_count,
                least(120, (production_count::float / nullif(target_count, 0)) * 100), -- Cap at 120%
                least(100, (production_count::float / nullif(target_count, 0)) * 100 * 
                      (attendance_count::float / nullif(total_employees, 0)) * 
                      (1 - (defect_count::float / nullif(production_count, 0)))),
                attendance_count,
                total_employees,
                defect_count,
                production_count
            ) on conflict (factory_id, date) do nothing;
            
            -- Log some sample activities for this day
            for j in 1..5 loop
                perform public.log_user_action(
                    (select id from users where factory_id = factory_record.id order by random() limit 1),
                    (array['login', 'production_update', 'quality_check', 'shift_start', 'shift_end'])[floor(random() * 5 + 1)],
                    jsonb_build_object('shift', 'morning', 'machine_id', floor(random() * 10 + 1)),
                    factory_record.id,
                    ('192.168.' || floor(random() * 255)::text || '.' || floor(random() * 255)::text)::inet,
                    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                );
            end loop;
        end loop;
    end loop;
    
    raise notice 'Generated test metrics for the last % days', days;
exception when others then
    raise exception 'Error generating test metrics: %', SQLERRM;
end;
$$;

-- Grant execute permission to postgres
grant execute on function public.generate_test_metrics(integer) to postgres;

-- =============================================
-- 12. Create a function to clean up test data
-- =============================================

create or replace function public.cleanup_test_data()
returns void
language plpgsql
as $$
begin
    -- Delete all test data
    delete from factory_metrics_daily;
    delete from user_activity_log;
    
    -- Reset sequences if needed
    perform setval(pg_get_serial_sequence('factory_metrics_daily', 'id'), 1, false);
    perform setval(pg_get_serial_sequence('user_activity_log', 'id'), 1, false);
    
    raise notice 'Cleaned up all test data';
exception when others then
    raise exception 'Error cleaning up test data: %', SQLERRM;
end;
$$;

-- Grant execute permission to postgres
grant execute on function public.cleanup_test_data() to postgres;

-- =============================================
-- 13. Create a function to get the current status
-- =============================================

create or replace function public.get_factory_dashboard_status()
returns jsonb
language plpgsql
as $$
declare
    result jsonb;
    factories_count bigint;
    metrics_count bigint;
    activities_count bigint;
    last_updated timestamptz;
begin
    -- Get counts
    select count(*) into factories_count from factories where status = 'active';
    select count(*) into metrics_count from factory_metrics_daily;
    select count(*) into activities_count from user_activity_log;
    select max(timestamp) into last_updated from user_activity_log;
    
    -- Build result
    result := jsonb_build_object(
        'factories', factories_count,
        'metrics', metrics_count,
        'activities', activities_count,
        'last_updated', last_updated,
        'status', 'operational',
        'version', '1.0.0',
        'tables', jsonb_build_array(
            jsonb_build_object('name', 'factories', 'count', (select count(*) from factories)),
            jsonb_build_object('name', 'factory_metrics_daily', 'count', (select count(*) from factory_metrics_daily)),
            jsonb_build_object('name', 'user_activity_log', 'count', (select count(*) from user_activity_log))
        )
    );
    
    return result;
end;
$$;

-- Grant execute permission to authenticated users
grant execute on function public.get_factory_dashboard_status() to authenticated;
