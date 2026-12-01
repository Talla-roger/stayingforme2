# Déployer Stayingforme sur Vercel

## État préalable

Le dossier contient une application React/Vite et `vercel.json` assure le repli SPA pour les routes profondes. Le dépôt n’est pas encore initialisé avec Git dans cet environnement et n’est pas relié à GitHub ou Vercel. Les annonces de démonstration ont été retirées ; le catalogue démarre vide. Les annonces administrées dans Supabase ne sont pas encore raccordées au catalogue public.

## 1. Publier le code sur GitHub

Créer un dépôt sous le compte `Talla-roger`, par exemple `stayingforme`, puis y envoyer le contenu de ce dossier. Garder le dépôt privé tant que le contenu et la configuration n’ont pas été revus. Ne jamais y ajouter `.env.local`, un mot de passe, une clé `service_role` ou un jeton d’accès. Le fichier `.gitignore` exclut déjà les fichiers `.env` et le dossier `dist`.

## 2. Créer le projet Vercel

Dans Vercel, importer le dépôt GitHub `Talla-roger/stayingforme`. Utiliser les réglages suivants :

- Framework : Vite
- Répertoire racine : `.`
- Commande d’installation : `npm install`
- Commande de build : `npm run build`
- Répertoire de sortie : `dist`

Vercel créera une URL `*.vercel.app`. Tester cette URL et les liens profonds, dont `/properties` et `/admin/login`, avant d’associer le domaine personnalisé.

## 3. Variables d’environnement

Dans Vercel → Project → Settings → Environment Variables, ajouter pour Production et Preview :

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<clé publique anon/publishable>
VITE_TURNSTILE_SITE_KEY=<clé publique Cloudflare Turnstile>
```

Les variables préfixées par `VITE_` sont intégrées au code navigateur : n’y placer que les clés publiques. La clé secrète Turnstile doit être configurée dans Supabase → Authentication → Bot and Abuse Protection, jamais dans Vercel. Ne jamais configurer `service_role`, `secret key` ou mot de passe d’administrateur dans le frontend. Toute modification des variables exige un nouveau déploiement.

Les migrations de schéma et de durcissement sont appliquées au projet `pkuhferwbenzeqjjfanf`. Le catalogue public n’interroge pas encore Supabase : il sera vide en ligne jusqu’à son raccordement aux annonces administrées. Appliquer également la migration MFA après le déploiement du flux de vérification et configurer Turnstile dans Vercel et Supabase avant de rouvrir la connexion admin.

## 4. Authentification Supabase

Dans Supabase → Authentication → URL Configuration :

- Site URL : `https://www.stayingforme.com`
- Redirect URLs : ajouter `https://www.stayingforme.com/**`, `https://stayingforme2.vercel.app/**` et `http://localhost:5173/**`.
- Pour tester des connexions sur les previews Vercel, ajouter aussi le motif exact conseillé dans la documentation Supabase, par exemple `https://*-<slug-vercel>.vercel.app/**`, en remplaçant le slug par celui du compte ou de l’équipe Vercel.

Garder l’inscription publique désactivée et créer manuellement le compte admin comme indiqué dans [SUPABASE_SETUP.md](SUPABASE_SETUP.md).

## 5. Connecter `www.stayingforme.com`

Le domaine dessert déjà un autre site. D’abord déployer et tester cette application sur l’URL `vercel.app`. Ensuite, dans le projet Vercel → Settings → Domains, ajouter `www.stayingforme.com`. Si Vercel indique que le domaine est affecté à un autre projet Vercel, utiliser l’action de déplacement affichant explicitement le projet source et le projet Stayingforme.

Chez le fournisseur DNS actuel, remplacer uniquement l’entrée qui dirige le sous-domaine `www` vers l’ancien site par le CNAME exact indiqué dans les réglages du domaine Vercel. Vercel peut proposer une cible générale telle que `cname.vercel-dns-0.com`, mais la cible affichée pour le projet fait foi. Ne pas changer les serveurs DNS de tout le domaine sans avoir recopié et vérifié tous les enregistrements existants.

Cette opération fera servir le nouveau site sur `www` après propagation DNS. Elle peut rendre l’ancien site inaccessible sur `www`. Ne pas toucher aux enregistrements MX, SPF, DKIM ou aux autres entrées qui desservent le courrier ou d’autres services. Vérifier le certificat HTTPS et tester le domaine une fois le DNS propagé. Le domaine racine `stayingforme.com` n’est pas configuré ici ; il peut rester sur l’ancien site tant qu’on ne l’ajoute pas séparément.

Les recommandations DNS sont propres au projet et peuvent changer ; utiliser les valeurs données dans Settings → Domains plutôt que recopier une adresse trouvée dans un ancien guide.

## Liens utiles

- [Déployer un projet Vite sur Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Configurer un domaine personnalisé Vercel](https://vercel.com/docs/domains/set-up-custom-domain)
- [Déplacer un domaine entre projets Vercel](https://vercel.com/docs/domains/working-with-domains/transfer-your-domain)
- [Configurer les URLs de redirection Supabase Auth](https://supabase.com/docs/guides/auth/redirect-urls)
