import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { MEDIA_MAX_BYTES } from '@afrisime/shared';
import sharp from 'sharp';
import { env } from './env';
import { ApiError } from './http/errors';
import { log } from './log';

/**
 * Photos (catalogue, KYC, réclamations). Le stockage est derrière une interface : disque du serveur
 * (développement, ou volume persistant sur Railway) ou Supabase Storage.
 * Les adresses enregistrées en base sont relatives (/media/…) : elles ne dépendent pas de l'hébergeur.
 */
export interface MediaStorage {
  put(key: string, data: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Buffer; contentType: string } | null>;
  remove(key: string): Promise<void>;
}

/** Clé sûre : dossier/fichier en minuscules, sans « .. » ni chemin absolu. */
const SAFE_KEY = /^[a-z0-9_-]+\/[a-z0-9_.-]+$/;
export const isSafeKey = (key: string) => SAFE_KEY.test(key) && !key.includes('..');

const CONTENT_TYPES: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};
const contentTypeOf = (key: string) =>
  CONTENT_TYPES[key.slice(key.lastIndexOf('.') + 1)] ?? 'application/octet-stream';

export function diskStorage(root: string): MediaStorage {
  const file = (key: string) => {
    if (!isSafeKey(key)) throw new Error(`Clé de média refusée : ${key}`);
    return path.join(root, key);
  };
  return {
    async put(key, data) {
      await mkdir(path.dirname(file(key)), { recursive: true });
      await writeFile(file(key), data);
    },
    async get(key) {
      if (!isSafeKey(key)) return null;
      try {
        return {
          data: await readFile(file(key)),
          contentType: contentTypeOf(key),
        };
      } catch {
        return null;
      }
    },
    async remove(key) {
      if (isSafeKey(key)) await rm(file(key), { force: true });
    },
  };
}

/**
 * Supabase Storage, par son API HTTP (aucune dépendance) : bucket PRIVÉ, lu uniquement par l'API
 * avec la clé service_role. Les photos publiques passent par /media (mise en cache), les privées
 * (kyc/, claims/) par des adresses signées.
 */
export type SupabaseStorage = MediaStorage & {
  /** Toutes les clés « dossier/fichier » du bucket (pour rapatrier les photos ailleurs). */
  list(): Promise<string[]>;
};

export function supabaseStorage(url: string, serviceKey: string, bucket: string): SupabaseStorage {
  const base = `${url.replace(/\/+$/, '')}/storage/v1`;
  const auth = { authorization: `Bearer ${serviceKey}`, apikey: serviceKey };
  const object = (key: string) => {
    if (!isSafeKey(key)) throw new Error(`Clé de média refusée : ${key}`);
    return `${base}/object/${bucket}/${key}`;
  };
  let bucketReady = false;

  async function ensureBucket() {
    if (bucketReady) return;
    const res = await fetch(`${base}/bucket`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ id: bucket, name: bucket, public: false }),
    });
    // 409 / « already exists » : déjà créé, c'est ce qu'on veut.
    if (!res.ok && res.status !== 409 && !(await res.text()).includes('already exists'))
      throw new Error(`Bucket ${bucket} impossible à créer (HTTP ${res.status})`);
    bucketReady = true;
  }

  async function upload(key: string, data: Buffer, contentType: string) {
    return fetch(object(key), {
      method: 'POST',
      headers: { ...auth, 'content-type': contentType, 'x-upsert': 'true', 'cache-control': '31536000' },
      body: new Uint8Array(data),
    });
  }

  /** Une page de la liste d'un dossier ; les sous-dossiers ont un id nul. */
  async function listPage(prefix: string, offset: number) {
    const res = await fetch(`${base}/object/list/${bucket}`, {
      method: 'POST',
      headers: { ...auth, 'content-type': 'application/json' },
      body: JSON.stringify({ prefix, limit: LIST_PAGE, offset, sortBy: { column: 'name', order: 'asc' } }),
    });
    if (!res.ok) throw new Error(`Liste du stockage refusée (HTTP ${res.status})`);
    return (await res.json()) as { name: string; id: string | null }[];
  }

  async function listAll(prefix: string) {
    const all: { name: string; id: string | null }[] = [];
    for (let offset = 0; ; offset += LIST_PAGE) {
      const page = await listPage(prefix, offset);
      all.push(...page);
      if (page.length < LIST_PAGE) return all;
    }
  }

  return {
    async list() {
      const folders = (await listAll('')).filter((e) => e.id === null).map((e) => e.name);
      const keys: string[] = [];
      for (const folder of folders) {
        for (const e of await listAll(folder)) {
          const key = `${folder}/${e.name}`;
          if (e.id !== null && isSafeKey(key)) keys.push(key);
        }
      }
      return keys;
    },
    async put(key, data, contentType) {
      let res = await upload(key, data, contentType);
      if (!res.ok && (res.status === 404 || (await res.clone().text()).includes('Bucket not found'))) {
        await ensureBucket();
        res = await upload(key, data, contentType);
      }
      if (!res.ok) throw new Error(`Envoi de la photo refusé par le stockage (HTTP ${res.status})`);
    },
    async get(key) {
      if (!isSafeKey(key)) return null;
      const res = await fetch(object(key), { headers: auth });
      if (!res.ok) return null;
      return {
        data: Buffer.from(await res.arrayBuffer()),
        contentType: res.headers.get('content-type') ?? 'application/octet-stream',
      };
    },
    async remove(key) {
      if (!isSafeKey(key)) return;
      await fetch(`${base}/object/${bucket}`, {
        method: 'DELETE',
        headers: { ...auth, 'content-type': 'application/json' },
        body: JSON.stringify({ prefixes: [key] }),
      });
    },
  };
}

const LIST_PAGE = 1000;

let override: MediaStorage | null = null;
let shared: MediaStorage | null = null;

/** Tests : stockage en mémoire. */
export function setMediaStorage(storage: MediaStorage | null) {
  override = storage;
}

export function mediaStorage(): MediaStorage {
  if (override) return override;
  if (shared) return shared;
  const e = env();
  const supabase = e.SUPABASE_URL && e.SUPABASE_SERVICE_ROLE_KEY;
  if (e.MEDIA_STORAGE === 'supabase' || (e.MEDIA_STORAGE === 'auto' && supabase)) {
    shared = supabaseStorage(e.SUPABASE_URL!, e.SUPABASE_SERVICE_ROLE_KEY!, e.MEDIA_BUCKET);
  } else {
    // Sur un hébergeur sans disque durable, MEDIA_DIR doit pointer vers un volume persistant.
    if (e.NODE_ENV === 'production' && e.MEDIA_STORAGE === 'auto')
      log.warn('photos stockées sur le disque du serveur : MEDIA_DIR doit être sur un volume persistant', {
        dir: e.MEDIA_DIR,
      });
    shared = diskStorage(path.resolve(e.MEDIA_DIR));
  }
  return shared;
}

/** Ancien stockage Supabase, source du rapatriement des photos (null si non configuré ou déjà actif). */
export function legacySupabaseStorage(): SupabaseStorage | null {
  const e = env();
  if (!e.SUPABASE_URL || !e.SUPABASE_SERVICE_ROLE_KEY) return null;
  if (e.MEDIA_STORAGE !== 'disk') return null;
  return supabaseStorage(e.SUPABASE_URL, e.SUPABASE_SERVICE_ROLE_KEY, e.MEDIA_BUCKET);
}

export const keyOf = (url: string | null) =>
  url?.startsWith('/media/') ? url.slice('/media/'.length) : null;

/**
 * Prépare une photo envoyée par l'équipe : format vérifié par son contenu (pas par son nom),
 * orientation corrigée, mise à la bonne taille, WebP compressé (léger à charger en 3G/4G).
 */
export type ImageShape =
  /** Recadrée pour remplir exactement la taille (photos produit, rayon, bannière). */
  | { width: number; height: number; fit: 'cover' }
  /** Réduite pour tenir dans la taille, sans recadrage ni fond (logo, transparence conservée). */
  | { width: number; height: number; fit: 'inside' };

export async function processImage(data: Buffer, shape: ImageShape | number): Promise<Buffer> {
  const { width, height, fit } =
    typeof shape === 'number' ? { width: shape, height: shape, fit: 'cover' as const } : shape;
  if (data.byteLength > MEDIA_MAX_BYTES) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Photo trop lourde (5 Mo maximum).',
      { field: 'file' },
      422,
    );
  }
  let format: string | undefined;
  try {
    format = (await sharp(data).metadata()).format;
  } catch {
    format = undefined;
  }
  if (!format || !['jpeg', 'png', 'webp'].includes(format)) {
    throw new ApiError(
      'VALIDATION_ERROR',
      'Formats acceptés : JPEG, PNG ou WebP.',
      { field: 'file' },
      422,
    );
  }
  const image = sharp(data, { limitInputPixels: 40_000_000 }).rotate();
  return (
    fit === 'cover'
      ? image.resize(width, height, { fit: 'cover', position: 'attention' })
      : image.resize(width, height, { fit: 'inside', withoutEnlargement: true })
  )
    .webp({ quality: fit === 'inside' ? 90 : 80, alphaQuality: 100 })
    .toBuffer();
}

/** Enregistre une photo et renvoie son adresse publique (relative). */
export async function storeImage(
  folder: 'products' | 'categories' | 'banners' | 'branding' | 'packs',
  ownerId: string,
  data: Buffer,
  shape: ImageShape | number,
) {
  const processed = await processImage(data, shape);
  const key = `${folder}/${ownerId.toLowerCase().replace(/[^a-z0-9_-]/g, '')}-${Date.now().toString(36)}.webp`;
  await mediaStorage().put(key, processed, 'image/webp');
  return `/media/${key}`;
}

/** Supprime une ancienne photo (sans faire échouer l'opération si elle a déjà disparu). */
export async function removeImage(url: string | null) {
  const key = keyOf(url);
  if (!key) return;
  await mediaStorage()
    .remove(key)
    .catch((error: unknown) => log.warn('ancienne photo non supprimée', { key, error }));
}
