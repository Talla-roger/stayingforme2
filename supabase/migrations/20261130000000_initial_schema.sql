-- Stayingforme: schéma initial, rôles, contraintes, RLS et Storage.
-- Le frontend utilise uniquement la clé publique anon/publishable.

create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 5 and 160),
  description text not null check (length(btrim(description)) between 20 and 10000),
  city text not null check (length(btrim(city)) between 2 and 100),
  neighborhood text not null check (length(btrim(neighborhood)) between 2 and 120),
  address text,
  price numeric(14,2) not null check (price > 0),
  rental_period text not null check (rental_period in ('night', 'week', 'month')),
  bedrooms integer not null check (bedrooms between 0 and 30),
  bathrooms integer not null check (bathrooms between 0 and 30),
  property_type text not null check (property_type in ('Studio', 'Appartement', 'Villa', 'Duplex', 'Autre')),
  amenities jsonb not null default '[]'::jsonb check (jsonb_typeof(amenities) = 'array'),
  conditions text,
  owner_name text not null check (length(btrim(owner_name)) between 2 and 160),
  owner_whatsapp text not null check (owner_whatsapp ~ '^237[0-9]{9}$'),
  availability boolean not null default true,
  featured boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.property_images (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  image_url text,
  storage_path text not null unique,
  position smallint not null check (position between 0 and 2),
  created_at timestamptz not null default now(),
  unique (property_id, position)
);

create table if not exists public.property_submissions (
  id uuid primary key default gen_random_uuid(),
  owner_name text not null check (length(btrim(owner_name)) between 2 and 160),
  owner_whatsapp text not null check (owner_whatsapp ~ '^237[0-9]{9}$'),
  owner_email text check (owner_email is null or owner_email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  title text not null check (length(btrim(title)) between 5 and 160),
  description text not null check (length(btrim(description)) between 20 and 10000),
  city text not null check (length(btrim(city)) between 2 and 100),
  neighborhood text not null check (length(btrim(neighborhood)) between 2 and 120),
  price numeric(14,2) not null check (price > 0),
  rental_period text not null check (rental_period in ('night', 'week', 'month')),
  bedrooms integer not null check (bedrooms between 0 and 30),
  bathrooms integer not null check (bathrooms between 0 and 30),
  property_type text not null check (property_type in ('Studio', 'Appartement', 'Villa', 'Duplex', 'Autre')),
  amenities jsonb not null default '[]'::jsonb check (jsonb_typeof(amenities) = 'array'),
  conditions text,
  availability boolean not null default true,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  converted_property_id uuid references public.properties(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.submission_images (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.property_submissions(id) on delete cascade,
  image_url text,
  storage_path text not null unique,
  position smallint not null check (position between 0 and 2),
  created_at timestamptz not null default now(),
  unique (submission_id, position)
);

create table if not exists public.site_settings (
  id boolean primary key default true check (id),
  platform_name text not null default 'Stayingforme',
  logo_url text,
  admin_whatsapp text check (admin_whatsapp is null or admin_whatsapp ~ '^237[0-9]{9}$'),
  contact_email text,
  presentation text,
  social_links jsonb not null default '{}'::jsonb check (jsonb_typeof(social_links) = 'object'),
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (true) on conflict (id) do nothing;

create index if not exists properties_public_created_idx on public.properties (created_at desc) where published;
create index if not exists properties_public_city_idx on public.properties (city) where published;
create index if not exists properties_public_price_idx on public.properties (price) where published;
create index if not exists properties_public_featured_idx on public.properties (featured, created_at desc) where published;
create index if not exists properties_public_availability_idx on public.properties (availability) where published;
create index if not exists properties_search_trgm_idx on public.properties using gin ((title || ' ' || city || ' ' || neighborhood) extensions.gin_trgm_ops);
create index if not exists property_images_property_idx on public.property_images (property_id, position);
create index if not exists submissions_admin_status_created_idx on public.property_submissions (status, created_at desc);
create index if not exists submission_images_submission_idx on public.submission_images (submission_id, position);
create unique index if not exists submissions_converted_property_idx on public.property_submissions (converted_property_id) where converted_property_id is not null;
create unique index if not exists submissions_pending_dedup_idx
  on public.property_submissions (lower(btrim(owner_whatsapp)), lower(btrim(title)), lower(btrim(city)))
  where status = 'pending';

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists properties_set_updated_at on public.properties;
create trigger properties_set_updated_at before update on public.properties
for each row execute function public.set_updated_at();
drop trigger if exists site_settings_set_updated_at on public.site_settings;
create trigger site_settings_set_updated_at before update on public.site_settings
for each row execute function public.set_updated_at();

-- Serialize publication attempts so the 200-row ceiling cannot race.
create or replace function public.enforce_published_property_limit()
returns trigger language plpgsql set search_path = public, pg_temp as $$
declare published_count integer;
begin
  if new.published and (tg_op = 'INSERT' or not old.published) then
    perform pg_advisory_xact_lock(74192841);
    select count(*) into published_count from public.properties where published;
    if published_count >= 200 then
      raise exception 'La limite de 200 annonces publiées est atteinte.' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists properties_enforce_published_limit on public.properties;
create trigger properties_enforce_published_limit before insert or update of published on public.properties
for each row execute function public.enforce_published_property_limit();

create or replace function public.enforce_property_image_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare image_count integer;
begin
  perform 1 from public.properties where id = new.property_id for update;
  if not found then raise exception 'Annonce introuvable.'; end if;
  select count(*) into image_count from public.property_images where property_id = new.property_id;
  if image_count >= 3 then raise exception 'Trois photos maximum par annonce.' using errcode = 'check_violation'; end if;
  return new;
end;
$$;
drop trigger if exists property_images_enforce_limit on public.property_images;
create trigger property_images_enforce_limit before insert on public.property_images
for each row execute function public.enforce_property_image_limit();

create or replace function public.enforce_submission_image_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare image_count integer; submission_status text;
begin
  select status into submission_status from public.property_submissions where id = new.submission_id for update;
  if not found or submission_status <> 'pending' then raise exception 'Proposition introuvable ou fermée.'; end if;
  select count(*) into image_count from public.submission_images where submission_id = new.submission_id;
  if image_count >= 3 then raise exception 'Trois photos maximum par proposition.' using errcode = 'check_violation'; end if;
  return new;
end;
$$;
drop trigger if exists submission_images_enforce_limit on public.submission_images;
create trigger submission_images_enforce_limit before insert on public.submission_images
for each row execute function public.enforce_submission_image_limit();

create or replace function public.submission_is_open(submission_id uuid)
returns boolean language sql stable security definer
set search_path = public, pg_temp as $$
  select exists (select 1 from public.property_submissions s where s.id = submission_id and s.status = 'pending');
$$;
revoke all on function public.submission_is_open(uuid) from public;
grant execute on function public.submission_is_open(uuid) to anon, authenticated;

-- Storage's RLS invokes this limited helper to cap anonymous uploads to 3 files per pending proposal.
create or replace function public.submission_upload_allowed(submission_id uuid)
returns boolean language plpgsql volatile security definer
set search_path = public, storage, pg_temp as $$
declare file_count integer;
begin
  if submission_id is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(submission_id::text, 15823));
  if not exists (select 1 from public.property_submissions s where s.id = submission_id and s.status = 'pending') then
    return false;
  end if;
  select count(*) into file_count from storage.objects o
    where o.bucket_id = 'submission-images' and split_part(o.name, '/', 1) = submission_id::text;
  return file_count < 3;
end;
$$;
revoke all on function public.submission_upload_allowed(uuid) from public;
grant execute on function public.submission_upload_allowed(uuid) to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.properties enable row level security;
alter table public.property_images enable row level security;
alter table public.property_submissions enable row level security;
alter table public.submission_images enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists admin_users_read_self on public.admin_users;
create policy admin_users_read_self on public.admin_users for select to authenticated using (user_id = auth.uid());

drop policy if exists properties_public_read on public.properties;
create policy properties_public_read on public.properties for select to anon, authenticated using (published);
drop policy if exists properties_admin_all on public.properties;
create policy properties_admin_all on public.properties for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists property_images_public_read on public.property_images;
create policy property_images_public_read on public.property_images for select to anon, authenticated using (
  exists (select 1 from public.properties p where p.id = property_id and p.published)
);
drop policy if exists property_images_admin_all on public.property_images;
create policy property_images_admin_all on public.property_images for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists submissions_public_insert on public.property_submissions;
create policy submissions_public_insert on public.property_submissions for insert to anon, authenticated with check (status = 'pending');
drop policy if exists submissions_admin_all on public.property_submissions;
create policy submissions_admin_all on public.property_submissions for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists submission_images_public_insert on public.submission_images;
create policy submission_images_public_insert on public.submission_images for insert to anon, authenticated with check (
  public.submission_is_open(submission_id)
  and image_url is null
  and storage_path ~ ('^' || submission_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
);
drop policy if exists submission_images_admin_all on public.submission_images;
create policy submission_images_admin_all on public.submission_images for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists submission_images_public_cleanup on public.submission_images;

drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings for select to anon, authenticated using (true);
drop policy if exists settings_admin_write on public.site_settings;
create policy settings_admin_write on public.site_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

revoke all on public.admin_users, public.properties, public.property_images, public.property_submissions, public.submission_images, public.site_settings from anon, authenticated;
grant select (id, title, description, city, neighborhood, address, price, rental_period, bedrooms, bathrooms, property_type, amenities, conditions, owner_whatsapp, availability, featured, published, created_at, updated_at) on public.properties to anon;
grant select (id, title, description, city, neighborhood, address, price, rental_period, bedrooms, bathrooms, property_type, amenities, conditions, owner_whatsapp, availability, featured, published, created_at, updated_at) on public.properties to authenticated;
grant insert, update, delete on public.properties to authenticated;
grant select on public.property_images to anon, authenticated;
grant insert, update, delete on public.property_images to authenticated;
grant insert (id, owner_name, owner_whatsapp, owner_email, title, description, city, neighborhood, price, rental_period, bedrooms, bathrooms, property_type, amenities, conditions, availability) on public.property_submissions to anon, authenticated;
grant select, update, delete on public.property_submissions to authenticated;
grant insert (id, submission_id, image_url, storage_path, position) on public.submission_images to anon, authenticated;
revoke delete on public.submission_images from anon;
grant select, update, delete on public.submission_images to authenticated;
grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;

create or replace view public.published_properties
with (security_invoker = true) as
select id, title, description, city, neighborhood, address, price, rental_period, bedrooms, bathrooms,
       property_type, amenities, conditions, owner_whatsapp, availability, featured, created_at, updated_at
from public.properties where published;
grant select on public.published_properties to anon, authenticated;

-- Keep owner_name and other admin-only columns out of direct public table reads.
create or replace view public.admin_properties
with (security_barrier = true) as
select * from public.properties where public.is_admin();
grant select on public.admin_properties to authenticated;

-- Keep both buckets private. Public image access is granted through Storage RLS only after publication.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('property-images', 'property-images', false, 5242880, array['image/jpeg','image/png','image/webp']),
  ('submission-images', 'submission-images', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists property_storage_public_read on storage.objects;
create policy property_storage_public_read on storage.objects for select to anon, authenticated using (
  bucket_id = 'property-images' and exists (
    select 1 from public.property_images i join public.properties p on p.id = i.property_id
    where i.storage_path = name and p.published
  )
);
drop policy if exists property_storage_admin_read on storage.objects;
create policy property_storage_admin_read on storage.objects for select to authenticated using (
  bucket_id = 'property-images' and public.is_admin()
);
drop policy if exists property_storage_admin_insert on storage.objects;
create policy property_storage_admin_insert on storage.objects for insert to authenticated with check (bucket_id = 'property-images' and public.is_admin());
drop policy if exists property_storage_admin_update on storage.objects;
create policy property_storage_admin_update on storage.objects for update to authenticated using (bucket_id = 'property-images' and public.is_admin()) with check (bucket_id = 'property-images' and public.is_admin());
drop policy if exists property_storage_admin_delete on storage.objects;
create policy property_storage_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'property-images' and public.is_admin());

drop policy if exists submission_storage_admin_read on storage.objects;
create policy submission_storage_admin_read on storage.objects for select to authenticated using (bucket_id = 'submission-images' and public.is_admin());
drop policy if exists submission_storage_public_insert on storage.objects;
create policy submission_storage_public_insert on storage.objects for insert to anon, authenticated with check (
  bucket_id = 'submission-images'
  and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9-]+\.(jpg|png|webp)$'
  and public.submission_upload_allowed(nullif(split_part(name, '/', 1), '')::uuid)
);
drop policy if exists submission_storage_admin_update on storage.objects;
create policy submission_storage_admin_update on storage.objects for update to authenticated using (bucket_id = 'submission-images' and public.is_admin()) with check (bucket_id = 'submission-images' and public.is_admin());
drop policy if exists submission_storage_admin_delete on storage.objects;
create policy submission_storage_admin_delete on storage.objects for delete to authenticated using (bucket_id = 'submission-images' and public.is_admin());
drop policy if exists submission_storage_public_cleanup on storage.objects;

comment on table public.properties is 'Annonces officielles ; une annonce publique doit avoir published = true.';
comment on table public.property_submissions is 'Propositions reçues, non visibles publiquement et initialisées au statut pending.';
comment on function public.enforce_published_property_limit() is 'Limite transactionnelle à 200 annonces publiées simultanément.';
