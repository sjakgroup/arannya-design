ALTER TABLE public.system_roles
  ADD COLUMN IF NOT EXISTS company_id uuid;

ALTER TABLE public.system_roles
  ADD COLUMN IF NOT EXISTS key text;

DO $migration$
DECLARE
  role_columns text;
  role_values text;
  index_record record;
BEGIN
  IF to_regprocedure('public.current_company_id()') IS NULL THEN
    RAISE EXCEPTION 'Run the tenant-context migration that defines public.current_company_id() before this migration.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'company_id'
  ) THEN
    RAISE EXCEPTION 'public.profiles.company_id is required to assign system roles to companies.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.system_roles WHERE company_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'system_roles already contains company-owned rows. Review the existing company assignments before running this legacy-role migration.';
  END IF;

  CREATE TEMP TABLE _system_role_company_map (
    role_id text NOT NULL,
    company_id uuid NOT NULL,
    PRIMARY KEY (role_id, company_id)
  ) ON COMMIT DROP;

  IF EXISTS (SELECT 1 FROM public.system_roles) AND NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE company_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'No profile companies were found to receive the existing system roles.';
  END IF;

  EXECUTE $sql$
    INSERT INTO _system_role_company_map (role_id, company_id)
    SELECT DISTINCT r.id::text, p.company_id
    FROM public.profiles p
    JOIN public.system_roles r
      ON lower(btrim(p.role::text)) = lower(btrim(r.id::text))
      OR lower(btrim(p.role::text)) = lower(btrim(r.name::text))
      OR (
        r.key IS NOT NULL
        AND lower(btrim(p.role::text)) = lower(btrim(r.key::text))
      )
    WHERE p.company_id IS NOT NULL
      AND nullif(btrim(p.role::text), '') IS NOT NULL
    ON CONFLICT DO NOTHING
  $sql$;

  INSERT INTO _system_role_company_map (role_id, company_id)
  SELECT r.id::text, c.company_id
  FROM public.system_roles r
  CROSS JOIN (SELECT DISTINCT company_id FROM public.profiles WHERE company_id IS NOT NULL) c
  WHERE NOT EXISTS (
    SELECT 1
    FROM _system_role_company_map assigned
    WHERE assigned.role_id = r.id::text
  )
  ON CONFLICT DO NOTHING;

  IF EXISTS (
    SELECT 1
    FROM public.system_roles r
    WHERE NOT EXISTS (
      SELECT 1 FROM _system_role_company_map m WHERE m.role_id = r.id::text
    )
  ) THEN
    RAISE EXCEPTION 'Could not map every system role to a company.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'role'
      AND data_type IN ('text', 'character varying', 'character')
  ) THEN
    EXECUTE $sql$
      UPDATE public.profiles p
      SET role = r.name
      FROM public.system_roles r
      JOIN _system_role_company_map m ON m.role_id = r.id::text
      WHERE p.company_id = m.company_id
        AND lower(btrim(p.role::text)) = lower(btrim(r.id::text))
    $sql$;
  END IF;

  FOR index_record IN
    SELECT idx.indexrelid::regclass AS index_name
    FROM pg_index idx
    JOIN pg_class tbl ON tbl.oid = idx.indrelid
    JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
    JOIN pg_attribute attr
      ON attr.attrelid = tbl.oid
     AND attr.attnum = idx.indkey[0]
    WHERE ns.nspname = 'public'
      AND tbl.relname = 'system_roles'
      AND idx.indisunique
      AND NOT idx.indisprimary
      AND idx.indnkeyatts = 1
      AND idx.indnatts = 1
      AND attr.attname IN ('name', 'key')
      AND NOT EXISTS (
        SELECT 1 FROM pg_constraint con WHERE con.conindid = idx.indexrelid
      )
  LOOP
    EXECUTE format('DROP INDEX %s', index_record.index_name);
  END LOOP;

  FOR index_record IN
    SELECT con.conname
    FROM pg_constraint con
    WHERE con.conrelid = 'public.system_roles'::regclass
      AND con.contype = 'u'
      AND (
        SELECT array_agg(attr.attname::text ORDER BY attr.attname::text)
        FROM unnest(con.conkey) AS key_column(attnum)
        JOIN pg_attribute attr
          ON attr.attrelid = con.conrelid
         AND attr.attnum = key_column.attnum
      ) IN (ARRAY['name']::text[], ARRAY['key']::text[])
  LOOP
    EXECUTE format('ALTER TABLE public.system_roles DROP CONSTRAINT %I', index_record.conname);
  END LOOP;

  WITH ranked AS (
    SELECT role_id, company_id,
      row_number() OVER (PARTITION BY role_id ORDER BY company_id) AS position
    FROM _system_role_company_map
  )
  UPDATE public.system_roles r
  SET company_id = ranked.company_id
  FROM ranked
  WHERE ranked.position = 1
    AND r.id::text = ranked.role_id;

  SELECT
    string_agg(format('%I', column_name), ', ' ORDER BY ordinal_position),
    string_agg(
      CASE WHEN column_name = 'company_id'
        THEN 'm.company_id'
        ELSE format('src.%I', column_name)
      END,
      ', ' ORDER BY ordinal_position
    )
  INTO role_columns, role_values
  FROM information_schema.columns
  WHERE table_schema = 'public'
    AND table_name = 'system_roles'
    AND column_name <> 'id'
    AND is_identity = 'NO'
    AND is_generated = 'NEVER';

  IF role_columns IS NOT NULL THEN
    EXECUTE format(
      'INSERT INTO public.system_roles (%s)
       SELECT %s
       FROM public.system_roles src
       JOIN (
         SELECT role_id, company_id,
           row_number() OVER (PARTITION BY role_id ORDER BY company_id) AS position
         FROM _system_role_company_map
       ) m ON src.id::text = m.role_id
       WHERE m.position > 1',
      role_columns,
      role_values
    );
  END IF;

  UPDATE public.system_roles
  SET key = company_id::text || ':' ||
    trim(both '_' FROM regexp_replace(lower(name), '[^a-z0-9]+', '_', 'g'))
  WHERE key IS NULL OR btrim(key) = '';

  IF EXISTS (SELECT 1 FROM public.system_roles WHERE company_id IS NULL) THEN
    RAISE EXCEPTION 'A system role could not be assigned to a company; no company IDs were changed.';
  END IF;

  ALTER TABLE public.system_roles
    ALTER COLUMN company_id SET DEFAULT public.current_company_id(),
    ALTER COLUMN company_id SET NOT NULL;

  FOR index_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'system_roles'
  LOOP
    EXECUTE format('DROP POLICY %I ON public.system_roles', index_record.policyname);
  END LOOP;

  ALTER TABLE public.system_roles ENABLE ROW LEVEL SECURITY;

  CREATE POLICY system_roles_company_select
    ON public.system_roles FOR SELECT TO authenticated
    USING (company_id = (SELECT public.current_company_id()));

  CREATE POLICY system_roles_company_insert
    ON public.system_roles FOR INSERT TO authenticated
    WITH CHECK (company_id = (SELECT public.current_company_id()));

  CREATE POLICY system_roles_company_update
    ON public.system_roles FOR UPDATE TO authenticated
    USING (company_id = (SELECT public.current_company_id()))
    WITH CHECK (company_id = (SELECT public.current_company_id()));

  CREATE POLICY system_roles_company_delete
    ON public.system_roles FOR DELETE TO authenticated
    USING (company_id = (SELECT public.current_company_id()));

  CREATE INDEX IF NOT EXISTS idx_system_roles_company_id
    ON public.system_roles (company_id);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_system_roles_company_name
    ON public.system_roles (company_id, name);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_system_roles_company_key
    ON public.system_roles (company_id, key);
END
$migration$;
