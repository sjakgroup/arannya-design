-- Check auth user
SELECT id, email, created_at, last_sign_in_at 
FROM auth.users 
WHERE id = '8cfea42d-d646-417d-a387-3e87d72bee03';

-- Check public user profile
SELECT u.*, c.name as company_name
FROM public.users u
LEFT JOIN public.companies c ON u.company_id = c.id
WHERE u.auth_user_id = '8cfea42d-d646-417d-a387-3e87d72bee03';

-- Check companies
SELECT * FROM public.companies;
