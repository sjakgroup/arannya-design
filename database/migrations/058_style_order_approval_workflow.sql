DO $migration$
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL
     OR to_regclass('public.style_order_approvals') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regclass('public.departments') IS NULL THEN
    RAISE EXCEPTION 'Tenant context, style_order_approvals, profiles, and departments are required before migration 058.';
  END IF;
END
$migration$;

ALTER TABLE public.style_order_approvals
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS department_id uuid,
  ADD COLUMN IF NOT EXISTS assigned_to uuid,
  ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '' CHECK (length(description) <= 2000),
  ADD COLUMN IF NOT EXISTS samples_submitted integer NOT NULL DEFAULT 0
    CHECK (samples_submitted BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS submitted_files jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(submitted_files) = 'array'),
  ADD COLUMN IF NOT EXISTS approved_files jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(approved_files) = 'array'),
  ADD COLUMN IF NOT EXISTS activity_history jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(activity_history) = 'array');

CREATE UNIQUE INDEX IF NOT EXISTS profiles_company_id_id_uidx
  ON public.profiles (company_id, id);
CREATE UNIQUE INDEX IF NOT EXISTS departments_company_id_id_uidx
  ON public.departments (company_id, id);

DO $assignment_constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'style_order_approvals_company_department_fk'
      AND conrelid = 'public.style_order_approvals'::regclass
  ) THEN
    ALTER TABLE public.style_order_approvals
      ADD CONSTRAINT style_order_approvals_company_department_fk
      FOREIGN KEY (company_id, department_id)
      REFERENCES public.departments (company_id, id)
      ON DELETE SET NULL (department_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'style_order_approvals_company_assignee_fk'
      AND conrelid = 'public.style_order_approvals'::regclass
  ) THEN
    ALTER TABLE public.style_order_approvals
      ADD CONSTRAINT style_order_approvals_company_assignee_fk
      FOREIGN KEY (company_id, assigned_to)
      REFERENCES public.profiles (company_id, id)
      ON DELETE SET NULL (assigned_to);
  END IF;
END
$assignment_constraints$;

ALTER TABLE public.style_order_approvals
  DROP CONSTRAINT IF EXISTS style_order_approvals_status_check;

ALTER TABLE public.style_order_approvals
  ADD CONSTRAINT style_order_approvals_status_check
  CHECK (status IN ('pending', 'submitted', 'approved', 'rejected'));

CREATE INDEX IF NOT EXISTS style_order_approvals_company_assignee_idx
  ON public.style_order_approvals (company_id, assigned_to);
CREATE INDEX IF NOT EXISTS style_order_approvals_company_due_date_idx
  ON public.style_order_approvals (company_id, due_date);

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'style-order-approval-files',
  'style-order-approval-files',
  false,
  26214400,
  ARRAY[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS style_order_approval_files_company_read ON storage.objects;
CREATE POLICY style_order_approval_files_company_read
  ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'style-order-approval-files'
    AND (storage.foldername(name))[1] = (SELECT public.current_company_id()::text)
  );

DROP POLICY IF EXISTS style_order_approval_files_company_insert ON storage.objects;
CREATE POLICY style_order_approval_files_company_insert
  ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'style-order-approval-files'
    AND (storage.foldername(name))[1] = (SELECT public.current_company_id()::text)
  );

DROP POLICY IF EXISTS style_order_approval_files_company_delete ON storage.objects;
CREATE POLICY style_order_approval_files_company_delete
  ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'style-order-approval-files'
    AND (storage.foldername(name))[1] = (SELECT public.current_company_id()::text)
  );

NOTIFY pgrst, 'reload schema';
