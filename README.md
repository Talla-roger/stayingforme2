# Stayingforme

Application React + Vite en français pour présenter des appartements meublés au Cameroun, recueillir des propositions et gérer les annonces localement.

## Démarrer

```bash
npm install
npm run dev
```

`npm run build` génère la version de production dans `dist/`.

## Fonctions disponibles

- Catalogue, recherche texte, filtres ville/type/période/budget et tri par prix ou date.
- Fiches détaillées avec galerie de trois photos maximum et contact WhatsApp.
- Formulaire de proposition avec validation, compression et téléversement de photos vers Supabase Storage lorsque Supabase est configuré. WhatsApp reste un moyen complémentaire de contacter l’administrateur.
- Connexion privée avec CAPTCHA Cloudflare Turnstile, second facteur TOTP et vérification du niveau MFA dans les politiques de la base.
- Gestion des annonces dans Supabase : création, modification, publication/dépublication, disponibilité, vedette, suppression et photos dans Storage.
- Gestion privée des propositions : consultation et filtrage par statut, décision, suppression des demandes et photos, puis préremplissage d’une annonce à partir d’une proposition acceptée.
- Politiques RLS et Storage durcies : annonces/images publiées lisibles publiquement, données privées de propriétaires réservées à l’admin, propositions invisibles au public et uploads limités par type, taille et nombre.
- Le catalogue public démarre sans annonce fictive ; les annonces créées dans l’administration Supabase ne sont pas encore raccordées au catalogue public.
- Maximum de 200 annonces publiées.

## Configuration et limites

Créez manuellement l’unique compte administrateur dans Supabase Auth et associez son UUID à `public.admin_users` comme indiqué dans [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md). Aucun mot de passe n’est stocké dans le frontend. Les routes d’administration vérifient `public.is_admin()` et les politiques RLS restent l’autorité pour les opérations de données.

Le numéro WhatsApp administrateur se règle dans Administration → Paramètres, au format `237XXXXXXXXX`. Le formulaire reste enregistrable sans ce numéro ; le bouton WhatsApp complémentaire n’apparaît que lorsqu’il est configuré.

Le catalogue public ne contient aucune annonce de démonstration. Les anciennes annonces de démonstration enregistrées dans IndexedDB sont supprimées au chargement. Les annonces administrées dans Supabase ne seront visibles publiquement qu’après le raccordement du catalogue. Les paramètres restent sur le navigateur. Les propositions sont stockées dans Supabase si les variables d’environnement sont configurées.

## Supabase (phase d’intégration)

Le schéma initial, les politiques RLS et les buckets sont appliqués au projet `pkuhferwbenzeqjjfanf`. Le compte `tbruceguelor@gmail.com` est associé au rôle administrateur. La migration `20261201090000_require_admin_mfa.sql` renforce les politiques pour exiger une session AAL2 ; le premier accès configure une application TOTP. Turnstile exige une clé publique dans Vercel et une clé secrète dans Supabase. Le catalogue public et les paramètres restent à intégrer à Supabase.

## Déploiement Vercel

La configuration SPA et le guide de déploiement GitHub/Vercel sont disponibles dans [docs/DEPLOIEMENT_VERCEL.md](docs/DEPLOIEMENT_VERCEL.md). Le domaine `www.stayingforme.com` n’est pas encore raccordé ; validez d’abord la version de prévisualisation et les migrations Supabase.
