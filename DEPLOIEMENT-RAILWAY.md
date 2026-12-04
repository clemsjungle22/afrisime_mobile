# Déploiement sur Railway

Un projet Railway contient la base PostgreSQL, l'API et le back-office. Les photos sont gardées sur
un volume (disque persistant) monté sur l'API. Les tâches planifiées sont lancées par l'API elle-même.

> Railway abandonne la configuration par fichier (`railway.json`) au 1er janvier 2027 : tous les
> réglages ci-dessous se saisissent dans l'interface (Settings de chaque service). Les fichiers
> `railway.json` du dépôt ne servent plus que de mémo.
>
> Région : **EU West (Amsterdam)** pour les trois services (Postgres compris), au plus près du Togo.

## 1. Créer le projet

1. Railway → **New Project** → **Deploy from GitHub repo** → ce dépôt. Railway détecte le monorepo et
   prépare un service par application : renommer `@afrisime/api` en `api` et `@afrisime/backoffice`
   en `backoffice` (clic sur le nom en haut du panneau), **supprimer** `@afrisime/mobile`.
2. **+ Add** → **Database** → **PostgreSQL**, région EU West.
   Dans le service Postgres → **Backups** : activer **Daily** et **Weekly**.
3. Tout régler (sections 2 et 3) avant de cliquer sur **Deploy** : les changements sont « staged ».

## 2. Service `api`

**Settings**
- Root Directory : *(vide : racine du dépôt, nécessaire pour les workspaces npm)*
- Region : EU West
- Build Command : `npm run build -w @afrisime/api`
- Watch Paths : `/apps/api/**`, `/packages/**`, `/package.json`, `/package-lock.json`
- Pre-deploy Command : `npm run db:migrate -w @afrisime/api` (timeout 300)
- Start Command : `npm run start:railway -w @afrisime/api`
- Healthcheck Path : `/health` (timeout 300) ; Serverless : **désactivé** ; Restart : On Failure
- **Volume** : clic droit sur le service → **Attach volume** → chemin de montage `/data`
- Networking → **Generate Domain** (adresse provisoire `….up.railway.app`)

**Variables** : reprendre celles de Vercel, puis ajuster :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (référence, réseau privé de Railway) |
| `NODE_ENV` | `production` |
| `AUTH_SECRET` | **identique à Vercel** (sinon tous les clients sont déconnectés) |
| `ADMIN_ENCRYPTION_KEY` | **identique à Vercel** (sinon toutes les 2FA de l'équipe sont illisibles) |
| `PAYMENT_WEBHOOK_SECRET`, `CRON_SECRET` | identiques à Vercel (`CRON_SECRET` obligatoire pour l'étape 4) |
| `SMS_PROVIDER`, `PAYMENT_PROVIDER`, `LOG_LEVEL` | comme sur Vercel |
| `MEDIA_STORAGE` | `disk` |
| `MEDIA_DIR` | `/data/media` |
| `JOBS_INTERVAL_SECONDS` | `60` |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | comme sur Vercel, **seulement le temps de rapatrier les photos** |

Au déploiement, Railway applique les migrations (`preDeployCommand`) puis vérifie `/health`.

## 3. Service `backoffice`

**Settings**
- Root Directory : *(vide)* ; Region : EU West
- Build Command : `npm run build -w @afrisime/backoffice`
- Watch Paths : `/apps/backoffice/**`, `/packages/shared/**`, `/package.json`, `/package-lock.json`
- Start Command : `npm run start:railway -w @afrisime/backoffice`
- Healthcheck Path : `/login` (timeout 300) ; Serverless : **désactivé**
- Networking → **Generate Domain**

**Variables** (Raw Editor) :

```
NODE_ENV=production
API_URL=https://${{api.RAILWAY_PUBLIC_DOMAIN}}
```

## 4. Copier les données (répétition, puis jour de la bascule)

**Base** : ouvrir temporairement un accès public à la base Railway
(`railway tcp-proxy create --port 5432 --service Postgres`), puis lancer la copie avec
`TARGET_DATABASE_URL=postgresql://<PGUSER>:<PGPASSWORD>@<adresse du proxy>/<PGDATABASE>`
(valeurs du service Postgres). La source est `DATABASE_URL` (Supabase). Puis :

```
npm run db:copy -w @afrisime/api              # première copie (cible vide)
npm run db:copy -w @afrisime/api -- --replace # copies suivantes (écrase la cible)
```

La source n'est jamais modifiée ; en cas d'erreur, la cible reste inchangée. Le script affiche le
nombre de lignes de chaque table et signale tout écart. **Fermer l'accès public ensuite**
(`railway tcp-proxy delete <id> --service Postgres --yes`).

**Photos** : à relancer jusqu'à `"done": true` (rejouable, les photos déjà copiées sont sautées) :

```
curl -X POST -H "Authorization: Bearer <CRON_SECRET>" https://<api>/v1/internal/media/import
```

## 5. Bascule

1. Prévenir l'équipe : aucune modification dans le back-office pendant la bascule.
2. `npm run db:copy -w @afrisime/api -- --replace`, puis le rapatriement des photos.
3. Railway → `api` et `backoffice` → Networking → **Custom Domain** : `api.<domaine>` et
   `backoffice.<domaine>` ; créer chez le registraire les enregistrements CNAME indiqués par Railway.
4. `backoffice` : `API_URL=https://api.<domaine>`.
5. Contrôle : connexion au back-office (2FA), catalogue et photos dans l'app, une commande test.

## 6. Après la bascule

- Retirer `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` du service `api`.
- App mobile : `EXPO_PUBLIC_API_URL=https://api.<domaine>`, puis nouvel APK.
- Garder Supabase et Vercel deux semaines en secours, puis résilier.
- Une seule instance de l'API (pas de réplicas) : le volume et les tâches planifiées l'exigent.
