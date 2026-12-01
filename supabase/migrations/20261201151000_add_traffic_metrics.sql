-- Count approximate unique browsers and WhatsApp outbound clicks without storing PII.
create table if not exists public.site_visitors (
  visitor_id uuid primary key,
  first_seen_at timestamptz not null default now()
);

create table if not exists public.whatsapp_clicks (
  id uuid primary key default gen_random_uuid(),
  visitor_id uuid not null,
  property_id uuid not null references public.properties(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.site_visitors enable row level security;
alter table public.whatsapp_clicks enable row level security;

revoke all on public.site_visitors, public.whatsapp_clicks from anon, authenticated;
grant insert (visitor_id) on public.site_visitors to anon, authenticated;
grant select on public.site_visitors to authenticated;
grant insert (visitor_id, property_id) on public.whatsapp_clicks to anon, authenticated;
grant select on public.whatsapp_clicks to authenticated;

drop policy if exists site_visitors_public_register on public.site_visitors;
create policy site_visitors_public_register on public.site_visitors
  for insert to anon, authenticated with check (true);
drop policy if exists site_visitors_admin_read on public.site_visitors;
create policy site_visitors_admin_read on public.site_visitors
  for select to authenticated using (public.is_admin());

drop policy if exists whatsapp_clicks_public_register on public.whatsapp_clicks;
create policy whatsapp_clicks_public_register on public.whatsapp_clicks
  for insert to anon, authenticated with check (
    exists (select 1 from public.properties p where p.id = property_id and p.published)
  );
drop policy if exists whatsapp_clicks_admin_read on public.whatsapp_clicks;
create policy whatsapp_clicks_admin_read on public.whatsapp_clicks
  for select to authenticated using (public.is_admin());

comment on table public.site_visitors is 'Approximate unique browser identifiers; no IP address or personal details are stored.';
comment on table public.whatsapp_clicks is 'Public outbound WhatsApp button clicks on published properties.';
