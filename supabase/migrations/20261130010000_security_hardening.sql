-- Phase 10: durcir les accès publics sans exposer les propositions privées.
-- Peut être appliquée après la migration initiale sur un projet déjà lié.

drop policy if exists properties_public_read on public.properties;
create policy properties_public_read on public.properties
  for select to anon, authenticated using (published);

drop policy if exists property_images_public_read on public.property_images;
create policy property_images_public_read on public.property_images
  for select to anon, authenticated using (
    exists (
      select 1 from public.properties p
      where p.id = property_id and p.published
    )
  );

drop policy if exists submission_images_public_insert on public.submission_images;
create policy submission_images_public_insert on public.submission_images
  for insert to anon, authenticated with check (
    public.submission_is_open(submission_id)
    and image_url is null
    and storage_path ~ ('^' || submission_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$')
  );

-- A UUID de proposition n'est pas un justificatif de propriété. Le public
-- peut déposer une proposition, mais seul l'administrateur peut effacer ses
-- métadonnées ou ses fichiers Storage.
drop policy if exists submission_images_public_cleanup on public.submission_images;
revoke delete on public.submission_images from anon;

-- Authenticated visitors receive only the public property columns. The admin
-- view checks the database role before exposing private owner fields.
revoke select on public.properties from authenticated;
grant select (id, title, description, city, neighborhood, address, price,
  rental_period, bedrooms, bathrooms, property_type, amenities, conditions,
  owner_whatsapp, availability, featured, published, created_at, updated_at)
  on public.properties to authenticated;

create or replace view public.admin_properties
with (security_barrier = true) as
select * from public.properties where public.is_admin();
grant select on public.admin_properties to authenticated;

drop policy if exists submission_storage_public_insert on storage.objects;
create policy submission_storage_public_insert on storage.objects
  for insert to anon, authenticated with check (
    bucket_id = 'submission-images'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9-]+\.(jpg|png|webp)$'
    and public.submission_upload_allowed(nullif(split_part(name, '/', 1), '')::uuid)
  );

drop policy if exists submission_storage_public_cleanup on storage.objects;

drop policy if exists property_storage_admin_read on storage.objects;
create policy property_storage_admin_read on storage.objects
  for select to authenticated using (
    bucket_id = 'property-images' and public.is_admin()
  );
