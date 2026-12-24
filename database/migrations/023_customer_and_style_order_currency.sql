ALTER TABLE public.customers
  ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';

ALTER TABLE public.style_orders
  ADD COLUMN IF NOT EXISTS fob_currency text NOT NULL DEFAULT 'USD';

UPDATE public.customers
SET currency = upper(trim(currency))
WHERE currency IS DISTINCT FROM upper(trim(currency));

UPDATE public.style_orders
SET fob_currency = upper(trim(fob_currency))
WHERE fob_currency IS DISTINCT FROM upper(trim(fob_currency));

ALTER TABLE public.customers
  DROP CONSTRAINT IF EXISTS customers_currency_format_check,
  ADD CONSTRAINT customers_currency_format_check
    CHECK (currency ~ '^[A-Z]{3}$');

ALTER TABLE public.style_orders
  DROP CONSTRAINT IF EXISTS style_orders_fob_currency_format_check,
  ADD CONSTRAINT style_orders_fob_currency_format_check
    CHECK (fob_currency ~ '^[A-Z]{3}$');
