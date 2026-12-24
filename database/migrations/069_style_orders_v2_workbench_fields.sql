-- Migration 069: columns required by the Style Orders V2 (Merchandising Workspace) screen.
-- Adds workbench fields to style_orders, swatch/notes to color_variants,
-- and a detail payload to purchase_orders. Run in the Supabase SQL Editor.

ALTER TABLE public.style_orders
  ADD COLUMN IF NOT EXISTS ex_factory_date date,
  ADD COLUMN IF NOT EXISTS fabric_composition text,
  ADD COLUMN IF NOT EXISTS fabric_gsm text,
  ADD COLUMN IF NOT EXISTS trims_accessories text,
  ADD COLUMN IF NOT EXISTS construction_notes text,
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS merchandising_meta jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.color_variants
  ADD COLUMN IF NOT EXISTS hex_color text,
  ADD COLUMN IF NOT EXISTS notes text;

ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS v2_detail jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_style_orders_company_archived
  ON public.style_orders (company_id, is_archived);

NOTIFY pgrst, 'reload schema';
