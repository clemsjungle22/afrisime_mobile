import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { requestOtp } from '@/server/auth/otp';
import { setDb } from '@/server/db/client';
import * as s from '@/server/db/schema';
import { seedDatabase } from '@/server/db/seed';
import { kingSmsSender, maskPhone, setSmsSender } from '@/server/sms';
import { createTestDb } from './pglite';

const CONFIG = { apiUrl: 'https://kingsms.test/api/v1/', apiKey: 'cle-de-test', clientId: 'client-42', sender: 'AFRISIME' };

type Call = { url: string; init: RequestInit };
/** Faux KING SMS PRO : rejoue les réponses données, dans l'ordre, et garde les appels reçus. */
function fakeKingSms(...replies: (() => Response)[]) {
  const calls: Call[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const reply = replies[Math.min(calls.length, replies.length) - 1];
    return reply!();
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}
const json = (status: number, body: unknown) => () =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const networkDown = () => {
  throw new TypeError('fetch failed');
};
const accepted = json(200, { messageId: '587854667', status: 'ACT', route: 'TG(TOGOCEL)', amount: 25 });

describe('KING SMS PRO', () => {
  it('envoie au bon format : en-têtes, numéro sans « + », expéditeur, SMS texte', async () => {
    const { calls, fetchImpl } = fakeKingSms(accepted);
    await kingSmsSender(CONFIG, fetchImpl).send('+22890123456', 'Votre code : 123456');

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://kingsms.test/api/v1/sms/send');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers.APIKEY).toBe('cle-de-test');
    expect(headers.CLIENTID).toBe('client-42');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      from: 'AFRISIME',
      to: '22890123456',
      message: 'Votre code : 123456',
      type: 0,
    });
  });

  it('réessaie une fois si le réseau ou le fournisseur flanche', async () => {
    const down = fakeKingSms(networkDown, accepted);
    await kingSmsSender(CONFIG, down.fetchImpl).send('+22890123456', 'x');
    expect(down.calls).toHaveLength(2);

    const busy = fakeKingSms(json(503, { error: 'busy' }), accepted);
    await kingSmsSender(CONFIG, busy.fetchImpl).send('+22890123456', 'x');
    expect(busy.calls).toHaveLength(2);
  });

  it('abandonne après deux échecs, avec une erreur claire pour le client', async () => {
    const { calls, fetchImpl } = fakeKingSms(networkDown);
    await expect(kingSmsSender(CONFIG, fetchImpl).send('+22890123456', 'x')).rejects.toMatchObject({
      code: 'SMS_UNAVAILABLE',
      status: 503,
    });
    expect(calls).toHaveLength(2);
  });

  it('accepte la réponse par lots (201) quand le SMS est parti', async () => {
    const { calls, fetchImpl } = fakeKingSms(
      json(201, {
        successful_sends: [{ contact: '22890123456', messageId: '99', status: 'ACT' }],
        failed_sends: [],
        successful_count: 1,
        failed_count: 0,
      }),
    );
    await expect(kingSmsSender(CONFIG, fetchImpl).send('+22890123456', 'x')).resolves.toBeUndefined();
    expect(calls).toHaveLength(1);
  });

  it('ne réessaie jamais un refus : clé invalide, solde insuffisant, numéro bloqué', async () => {
    for (const reply of [
      json(401, { error: 'Unauthorized' }),
      json(200, { messageId: '1', status: 'NSF' }),
      json(200, { messageId: '2', status: 'BLO' }),
      // Format par lots : numéro refusé, rien d'envoyé.
      json(201, {
        successful_sends: [],
        failed_sends: [{ contact: '22890123456', error: 'Invalid phone number' }],
        total_contacts: 1,
        successful_count: 0,
        failed_count: 1,
      }),
    ]) {
      const { calls, fetchImpl } = fakeKingSms(reply);
      await expect(kingSmsSender(CONFIG, fetchImpl).send('+22890123456', 'x')).rejects.toMatchObject({
        code: 'SMS_UNAVAILABLE',
      });
      expect(calls).toHaveLength(1);
    }
  });

  it('masque le numéro dans les journaux', () => {
    expect(maskPhone('+22890123456')).toBe('+228•••••456');
  });
});

describe('demande de code quand le SMS ne part pas', () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  beforeAll(async () => {
    t = await createTestDb();
    await seedDatabase(t.db);
    setDb(t.db);
  });
  afterAll(async () => {
    setSmsSender(null);
    setDb(null);
    await t.close();
  });

  it('retire la demande : le client peut redemander tout de suite', async () => {
    const phone = '+22890777001';
    setSmsSender(kingSmsSender(CONFIG, fakeKingSms(json(200, { status: 'NSF' })).fetchImpl));
    await expect(requestOtp(t.db, phone, '9.9.9.1')).rejects.toMatchObject({ code: 'SMS_UNAVAILABLE' });
    expect(await t.db.select().from(s.otpRequests).where(eq(s.otpRequests.phone, phone))).toHaveLength(0);

    const sent: string[] = [];
    setSmsSender({ send: async (to) => void sent.push(to) });
    await expect(requestOtp(t.db, phone, '9.9.9.1')).resolves.toMatchObject({ expiresIn: 300 });
    expect(sent).toEqual([phone]);
  });
});
