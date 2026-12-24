DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.customers') IS NULL
     OR to_regclass('public.style_orders') IS NULL THEN
    RAISE EXCEPTION 'Tenant context, customers, and style_orders are required before migration 056.';
  END IF;
END
$migration$;

CREATE TABLE IF NOT EXISTS public.approval_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  customer_id uuid,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  category text NOT NULL CHECK (length(btrim(category)) BETWEEN 1 AND 80),
  approved_by text NOT NULL CHECK (approved_by IN ('Buyer', 'Internal', 'Agency')),
  creates_for text NOT NULL
    CHECK (creates_for IN ('whole_style', 'each_colorway', 'each_fabric')),
  auto_add_on_confirm boolean NOT NULL DEFAULT true,
  critical_before_ppm boolean NOT NULL DEFAULT false,
  due_days integer NOT NULL DEFAULT 0 CHECK (due_days BETWEEN 0 AND 180),
  due_rule text NOT NULL
    CHECK (due_rule IN ('after_order_confirmation', 'before_fob_date')),
  samples_required integer NOT NULL DEFAULT 0 CHECK (samples_required BETWEEN 0 AND 50),
  samples_reusable boolean NOT NULL DEFAULT false,
  instructions text NOT NULL DEFAULT '' CHECK (length(instructions) <= 2000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  FOREIGN KEY (company_id, customer_id)
    REFERENCES public.customers (company_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS approval_types_company_active_category_idx
  ON public.approval_types (company_id, is_active, category);
CREATE INDEX IF NOT EXISTS approval_types_company_customer_idx
  ON public.approval_types (company_id, customer_id);

CREATE TABLE IF NOT EXISTS public.style_order_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT public.current_company_id()
    REFERENCES public.companies(id) ON DELETE CASCADE,
  style_order_id uuid NOT NULL,
  approval_type_id uuid NOT NULL,
  scope_type text NOT NULL
    CHECK (scope_type IN ('whole_style', 'colorway', 'fabric')),
  scope_key text NOT NULL CHECK (length(btrim(scope_key)) BETWEEN 1 AND 200),
  scope_label text NOT NULL CHECK (length(btrim(scope_label)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved')),
  approved_at timestamptz,
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  remarks text NOT NULL DEFAULT '' CHECK (length(remarks) <= 2000),
  added_manually boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, style_order_id, approval_type_id, scope_type, scope_key),
  FOREIGN KEY (company_id, style_order_id)
    REFERENCES public.style_orders (company_id, id) ON DELETE CASCADE,
  FOREIGN KEY (company_id, approval_type_id)
    REFERENCES public.approval_types (company_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS style_order_approvals_company_style_idx
  ON public.style_order_approvals (company_id, style_order_id);
CREATE INDEX IF NOT EXISTS style_order_approvals_company_type_idx
  ON public.style_order_approvals (company_id, approval_type_id);

ALTER TABLE public.approval_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.style_order_approvals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS approval_types_company_isolation ON public.approval_types;
CREATE POLICY approval_types_company_isolation
  ON public.approval_types
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

DROP POLICY IF EXISTS style_order_approvals_company_isolation ON public.style_order_approvals;
CREATE POLICY style_order_approvals_company_isolation
  ON public.style_order_approvals
  FOR ALL TO authenticated
  USING (company_id = (SELECT public.current_company_id()))
  WITH CHECK (company_id = (SELECT public.current_company_id()));

REVOKE ALL ON public.approval_types, public.style_order_approvals FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.approval_types, public.style_order_approvals TO authenticated;

NOTIFY pgrst, 'reload schema';
