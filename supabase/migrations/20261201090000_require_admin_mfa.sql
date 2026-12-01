-- Require a verified second factor for every privileged admin operation.
-- The account membership check is exposed separately for the login flow so
-- it can enroll a factor before gaining access to protected data.

create or replace function public.is_admin_account()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;
revoke all on function public.is_admin_account() from public;
grant execute on function public.is_admin_account() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    and exists (
      select 1 from public.admin_users where user_id = auth.uid()
    );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

comment on function public.is_admin() is
  'True only for an admin account with an AAL2-verified Supabase session.';
