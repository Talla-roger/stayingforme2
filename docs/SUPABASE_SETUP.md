# Initialiser Supabase pour Stayingforme

## 1. Créer le projet et configurer les variables

Créez un projet Supabase. Copiez `.env.example` vers `.env.local`, puis renseignez l’URL du projet et sa clé publique anon/publishable. Ces valeurs peuvent être livrées au navigateur ; la clé `service_role` ne doit jamais figurer dans le frontend ni dans un fichier `.env` préfixé par `VITE_`.

Redémarrez Vite après toute modification de `.env.local`.

## 2. Appliquer le schéma

Avec la CLI Supabase installée et authentifiée, liez le dossier au projet puis appliquez la migration :

```bash
npx supabase login
npx supabase link --project-ref VOTRE_PROJECT_REF
npx supabase db push
```

Les migrations dans `supabase/migrations/` créent les tables, contraintes, index, règles RLS et les deux buckets privés `property-images` et `submission-images`. La migration `20261130010000_security_hardening.sql` applique les corrections de sécurité de la phase 10 aux projets ayant déjà reçu le schéma initial. Le fichier `supabase/seed.sql` ne crée que les paramètres par défaut, sans fausses annonces.

## 3. Créer l’administrateur unique

Dans Supabase → Authentication → Users, créez manuellement l’utilisateur administrateur. Désactivez l’inscription publique dans Authentication → Providers / Sign In settings. Ensuite, dans le SQL Editor, associez son UUID au rôle administrateur :

```sql
insert into public.admin_users (user_id)
select id from auth.users where email = 'admin@votre-domaine.cm'
on conflict (user_id) do nothing;
```

Ne mettez aucun mot de passe dans le code ou dans une migration. `public.is_admin()` vérifie cette association côté base ; masquer une route React ne suffit pas à autoriser une opération.

## 4. Connexion par lien e-mail et double authentification

Dans Supabase → Authentication → URL Configuration, définissez l’URL du site et ajoutez comme URL de redirection autorisée l’adresse de la page de connexion, par exemple `https://www.stayingforme.com/admin/login`. Ajoutez aussi les URL de prévisualisation et de développement que vous utilisez. Supabase n’accepte que les redirections présentes dans cette liste.

La connexion privée utilise le modèle standard « Magic Link » de Supabase : l’administrateur reçoit un lien à usage unique et le compte n’est pas créé automatiquement (`shouldCreateUser: false`). Aucun SMTP Resend ni modèle d’e-mail personnalisé n’est nécessaire pour ce mode. Le fournisseur e-mail intégré de Supabase est limité aux adresses des membres de l’organisation et à 2 e-mails par heure ; cela convient uniquement à un accès privé à faible fréquence. Pour envoyer des messages à d’autres adresses ou augmenter le volume, il faut configurer un SMTP personnalisé et vérifier son domaine DNS.

Le formulaire présente aussi une petite question de calcul comme filtre anti-robot léger. Cette vérification se fait dans le navigateur et ne constitue pas une protection contre un attaquant déterminé ; les limites d’envoi Supabase, le facteur TOTP et les règles AAL2 de la base restent les protections importantes.

La double authentification admin utilise une application TOTP compatible (par exemple Google Authenticator, Microsoft Authenticator ou 1Password). Après avoir cliqué sur le lien e-mail, l’administrateur saisit le code TOTP. Au premier accès, il scanne le QR code et confirme le code à 6 chiffres. La migration `20261201090000_require_admin_mfa.sql` exige une session AAL2 dans `public.is_admin()`, ce qui protège aussi les opérations RLS indépendamment de l’interface.

## 5. Règles de données et photos

- Les visiteurs anonymes lisent les annonces publiées et leurs images autorisées ; ils ne peuvent pas modifier les annonces.
- Ils peuvent insérer une proposition en statut `pending` et téléverser au maximum trois images de 5 Mo, en JPG, PNG ou WEBP. Les propositions et leurs images ne sont pas lisibles par les visiteurs.
- Seul l’utilisateur inscrit dans `admin_users` peut consulter/gérer les propositions, gérer les annonces et modifier les paramètres. La page Administration → Propositions permet de filtrer, accepter, refuser ou supprimer une demande.
- La lecture publique autorise les annonces publiées et leurs métadonnées d’images, y compris pour une session authentifiée non administrateur. Les données de proposition n’ont aucune politique de lecture publique.
- Les visiteurs, même connectés, n’ont qu’un droit de lecture sur les colonnes publiques des annonces. Les champs complets, notamment le nom du propriétaire, sont servis par `admin_properties`, une vue qui filtre avec `public.is_admin()`.
- Le public ne peut pas supprimer les fichiers ou métadonnées d’une proposition. Un UUID de proposition n’est pas considéré comme un secret prouvant la propriété ; le nettoyage des uploads partiels est réservé à l’administrateur.
- Une proposition acceptée peut préremplir un brouillon d’annonce. Ses photos privées sont copiées vers le stockage des annonces au moment de l’enregistrement. La publication reste une action explicite de l’administrateur ; l’association à l’annonce est conservée dans `converted_property_id`.
- Un déclencheur transactionnel sérialise les publications et bloque la 201e annonce. Les contraintes et déclencheurs limitent également chaque galerie à trois images.
- Les buckets restent privés. Pour afficher une image d’annonce, le client doit demander une URL signée après contrôle de la règle Storage ; une photo de proposition reste réservée à l’administrateur.
- La détection de doublons bloque une proposition en attente ayant le même WhatsApp, titre et ville. Elle permet de nouvelles propositions après décision sur la précédente.

Les propositions publiques sont soumises aux validations SQL, à une limite de fichiers et à une contrainte d’unicité ; ces règles ne remplacent pas un anti-spam complet. Avant d’ouvrir largement le formulaire, ajouter une protection CAPTCHA ou un flux d’upload contrôlé par Edge Function, avec limitation de débit adaptée.

## État d’intégration

Le formulaire et l’administration des propositions utilisent `src/services/submissionService.js`, `src/services/proposalService.js` et `src/services/supabase.js` lorsque `.env.local` est présent. Le catalogue public et les paramètres restent locaux. Le schéma initial, le durcissement de sécurité et la migration MFA sont versionnés dans `supabase/migrations/`.
