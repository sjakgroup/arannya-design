-- Check if there are any companies in the database
SELECT id, name, created_at FROM public.companies LIMIT 5;

-- Check if the current user exists in the users table
SELECT * FROM public.users WHERE email = 'admin@example.com' LIMIT 1;

-- Check if the current user has a company_id
SELECT u.id, u.email, u.role, c.name as company_name 
FROM public.users u
LEFT JOIN public.companies c ON u.company_id = c.id
WHERE u.email = 'admin@example.com';

-- Check if the company_id in users table exists in companies table
SELECT u.id as user_id, u.email, u.company_id, c.name as company_name
FROM public.users u
LEFT JOIN public.companies c ON u.company_id = c.id
WHERE u.company_id IS NOT NULL AND c.id IS NULL;
