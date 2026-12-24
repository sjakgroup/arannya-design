-- The public company registration procedure stores the selected industry.
ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS industry TEXT;
