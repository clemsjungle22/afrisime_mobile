import { DeleteAccountBody, type UserProfile } from '@afrisime/shared';
import { blockersOf, eraseMockAccount } from '../account';
import { createMockDebt } from '../credit';
import { loadDb, resetMockDb } from '../db';

beforeEach(() => resetMockDb());

const T0 = Date.parse('2026-10-05T09:00:00.000Z');

describe('suppression de compte du mode démo', () => {
  it('bloquée tant qu’une dette de crédit reste à rembourser', async () => {
    const db = await loadDb();
    expect(blockersOf(db, 'u1', T0)).toEqual([]);
    db.credit.u1 = { account: { limit: 20_000, termDays: 10, status: 'active' }, request: null, debts: [], repayments: [] };
    createMockDebt(db, 'u1', { id: 'o1', orderNumber: 'AFS-1', total: 10_000 }, T0);
    db.credit.u1.debts[0]!.paid = 2_500;
    const blockers = blockersOf(db, 'u1', T0);
    expect(blockers.map((b) => b.kind)).toEqual(['credit_debt']);
    expect(blockers[0]!.message).toMatch(/7[\s  ]500/);
  });

  it('efface le profil et les données personnelles, garde le crédit', async () => {
    const db = await loadDb();
    db.users.u1 = { id: 'u1', phone: '+22890123456' } as UserProfile;
    db.favorites.u1 = ['riz'];
    db.addresses.u1 = [];
    db.credit.u1 = { account: null, request: null, debts: [], repayments: [] };
    eraseMockAccount(db, 'u1');
    expect(db.users.u1).toBeUndefined();
    expect(db.favorites.u1).toBeUndefined();
    expect(db.addresses.u1).toBeUndefined();
    expect(db.credit.u1).toBeDefined();
  });

  it('mot de confirmation : SUPPRIMER, sans tenir compte des majuscules', () => {
    expect(DeleteAccountBody.safeParse({ confirm: ' supprimer ' }).success).toBe(true);
    expect(DeleteAccountBody.safeParse({ confirm: 'oui' }).success).toBe(false);
  });
});
