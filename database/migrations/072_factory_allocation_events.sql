-- Allocation audit trail / version management for the Smart Line Planner.
-- Every planning change (move, split, hold, resume, unallocate, cascade
-- shift, closure redistribution) appends one immutable event row.
-- Historical planning records are never deleted — events are append-only.

CREATE TABLE IF NOT EXISTS public.factory_allocation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id(),
  unit_id uuid,
  factory_allocation_id uuid,
  parent_allocation_id uuid,
  style_order_id uuid,
  event_type text NOT NULL CHECK (event_type IN (
    'allocated', 'moved', 'split', 'merged', 'quantity_changed',
    'held', 'resumed', 'unallocated', 'shifted',
    'unit_closure', 'line_closure', 'undo'
  )),
  -- previous planning state
  previous_unit_id uuid,
  previous_factory_name text,
  previous_floor_name text,
  previous_line_number integer,
  previous_start_date date,
  previous_end_date date,
  previous_quantity numeric,
  -- new planning state
  new_unit_id uuid,
  new_factory_name text,
  new_floor_name text,
  new_line_number integer,
  new_start_date date,
  new_end_date date,
  new_quantity numeric,
  transferred_quantity numeric,
  reason text,
  actor_id uuid,
  actor_name text,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS factory_allocation_events_company_unit_idx
  ON public.factory_allocation_events (company_id, unit_id);
CREATE INDEX IF NOT EXISTS factory_allocation_events_allocation_idx
  ON public.factory_allocation_events (company_id, factory_allocation_id);
CREATE INDEX IF NOT EXISTS factory_allocation_events_order_idx
  ON public.factory_allocation_events (company_id, style_order_id);
CREATE INDEX IF NOT EXISTS factory_allocation_events_created_idx
  ON public.factory_allocation_events (company_id, created_at DESC);

ALTER TABLE public.factory_allocation_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS factory_allocation_events_company_select
  ON public.factory_allocation_events;
CREATE POLICY factory_allocation_events_company_select
  ON public.factory_allocation_events FOR SELECT TO authenticated
  USING (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS factory_allocation_events_company_insert
  ON public.factory_allocation_events;
CREATE POLICY factory_allocation_events_company_insert
  ON public.factory_allocation_events FOR INSERT TO authenticated
  WITH CHECK (company_id = (SELECT public.current_company_id()));

-- Append-only: no update/delete policies for authenticated users.
