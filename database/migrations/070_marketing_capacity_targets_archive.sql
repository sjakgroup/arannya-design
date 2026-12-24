-- 070: Soft-archive support for marketing capacity targets.
-- Past target offers must never be hard-deleted; the Capacity Planner
-- archives rows (is_archived = true) instead, and can un-archive them.

ALTER TABLE public.marketing_capacity_targets
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS marketing_capacity_targets_company_archived_idx
  ON public.marketing_capacity_targets (company_id, is_archived);

NOTIFY pgrst, 'reload schema';
