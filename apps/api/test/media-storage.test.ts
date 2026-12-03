import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabaseStorage } from '@/server/media';

type Call = { url: string; method: string; headers: Record<string, string>; body?: unknown };

/** Faux Supabase Storage : un bucket absent au départ, des objets en mémoire. */
function fakeSupabase() {
  const calls: Call[] = [];
  const objects = new Map<string, { data: Buffer; type: string }>();
  let bucketExists = false;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const headers = init.headers as Record<string, string>;
    calls.push({ url, method, headers, body: init.body });
    const path = url.replace('https://projet.supabase.co/storage/v1', '');
    if (path === '/bucket' && method === 'POST') {
      bucketExists = true;
      return new Response('{}', { status: 200 });
    }
    const m = path.match(/^\/object\/media\/(.+)$/);
    if (m && method === 'POST') {
      if (!bucketExists) return new Response('{"message":"Bucket not found"}', { status: 404 });
      objects.set(m[1]!, {
        data: Buffer.from(init.body as Uint8Array),
        type: headers['content-type']!,
      });
      return new Response('{}', { status: 200 });
    }
    if (m && method === 'GET') {
      const o = objects.get(m[1]!);
      return o
        ? new Response(new Uint8Array(o.data), { headers: { 'content-type': o.type } })
        : new Response('{}', { status: 400 });
    }
    if (path === '/object/media' && method === 'DELETE') {
      for (const k of JSON.parse(init.body as string).prefixes) objects.delete(k);
      return new Response('[]', { status: 200 });
    }
    return new Response('?', { status: 500 });
  });
  return { calls, objects };
}

afterEach(() => vi.unstubAllGlobals());

describe('stockage Supabase', () => {
  it('crée le bucket privé au premier envoi, relit, supprime', async () => {
    const { calls, objects } = fakeSupabase();
    const storage = supabaseStorage('https://projet.supabase.co/', 'cle-service-role-de-test', 'media');

    await storage.put('products/riz-1.webp', Buffer.from('image'), 'image/webp');
    expect(objects.has('products/riz-1.webp')).toBe(true);
    const bucket = calls.find((c) => c.url.endsWith('/bucket'));
    expect(JSON.parse(bucket!.body as string)).toMatchObject({ id: 'media', public: false });
    expect(calls[0]!.headers.authorization).toBe('Bearer cle-service-role-de-test');

    // Bucket créé une seule fois.
    await storage.put('kyc/abc.webp', Buffer.from('pièce'), 'image/webp');
    expect(calls.filter((c) => c.url.endsWith('/bucket'))).toHaveLength(1);

    const file = await storage.get('products/riz-1.webp');
    expect(file?.data.toString()).toBe('image');
    expect(file?.contentType).toBe('image/webp');
    expect(await storage.get('products/absent.webp')).toBeNull();

    await storage.remove('products/riz-1.webp');
    expect(objects.has('products/riz-1.webp')).toBe(false);
  });

  it('refuse les clés dangereuses', async () => {
    fakeSupabase();
    const storage = supabaseStorage('https://projet.supabase.co', 'cle-service-role-de-test', 'media');
    await expect(storage.put('../secret', Buffer.from('x'), 'image/webp')).rejects.toThrow();
    expect(await storage.get('../secret')).toBeNull();
  });
});
