-- Valeurs de départ non sensibles. Aucun logement fictif n'est publié.
insert into public.site_settings (id, platform_name, social_links)
values (true, 'Stayingforme', '{}'::jsonb)
on conflict (id) do nothing;
