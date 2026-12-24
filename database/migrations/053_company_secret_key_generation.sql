-- Ensure every company has a unique server-generated API secret key.

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS company_secret_key TEXT;

ALTER TABLE public.companies
  ALTER COLUMN company_secret_key
  SET DEFAULT replace(gen_random_uuid()::TEXT, '-', '');

DO $migration$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'companies'
      AND column_name = 'secret_key'
  ) THEN
    EXECUTE $sql$
      UPDATE public.companies
      SET company_secret_key = NULLIF(BTRIM(secret_key), '')
      WHERE NULLIF(BTRIM(company_secret_key), '') IS NULL
        AND NULLIF(BTRIM(secret_key), '') IS NOT NULL
    $sql$;
  END IF;
END
$migration$;

UPDATE public.companies
SET company_secret_key = replace(gen_random_uuid()::TEXT, '-', '')
WHERE NULLIF(BTRIM(company_secret_key), '') IS NULL;

WITH duplicate_keys AS (
  SELECT
    id,
    ROW_NUMBER() OVER (PARTITION BY company_secret_key ORDER BY id) AS row_number
  FROM public.companies
  WHERE company_secret_key IS NOT NULL
)
UPDATE public.companies AS company
SET company_secret_key = replace(gen_random_uuid()::TEXT, '-', '')
FROM duplicate_keys
WHERE duplicate_keys.id = company.id
  AND duplicate_keys.row_number > 1;

ALTER TABLE public.companies
  ALTER COLUMN company_secret_key SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS companies_company_secret_key_unique
  ON public.companies (company_secret_key);

CREATE OR REPLACE FUNCTION public.ensure_company_secret_key()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $function$
BEGIN
  IF NULLIF(BTRIM(NEW.company_secret_key), '') IS NULL THEN
    NEW.company_secret_key := replace(gen_random_uuid()::TEXT, '-', '');
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS set_company_secret_key ON public.companies;
CREATE TRIGGER set_company_secret_key
  BEFORE INSERT OR UPDATE OF company_secret_key ON public.companies
  FOR EACH ROW
  EXECUTE FUNCTION public.ensure_company_secret_key();
