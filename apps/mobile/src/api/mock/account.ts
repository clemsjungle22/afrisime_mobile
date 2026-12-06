import {
  AccountDeleted,
  AccountDeletionCheck,
  type DeletionBlocker,
  FINAL_ORDER_STATUSES,
  formatFCFA,
} from '@afrisime/shared';
import { withAuth, withRetry } from '../client';
import { requireUser } from './authServer';
import { type MockDb, loadDb, saveDb } from './db';
import { loyaltyOf } from './loyalty';
import { materialize } from './orderServer';
import { mockError, simulate } from './simulate';
import { creditBalance } from './storeCredit';

/** Suppression de compte du mode démo : mêmes blocages que le serveur, puis effacement des données du client. */

export function blockersOf(db: MockDb, userId: string, now: number): DeletionBlocker[] {
  const blockers: DeletionBlocker[] = [];
  const debt = (db.credit?.[userId]?.debts ?? [])
    .filter((d) => d.status === 'open')
    .reduce((sum, d) => sum + d.amount - d.paid, 0);
  if (debt > 0)
    blockers.push({ kind: 'credit_debt', message: `Il vous reste ${formatFCFA(debt)} à rembourser sur votre crédit.` });
  const open = (db.orders[userId] ?? []).map((o) => materialize(o, now)).filter((o) => !FINAL_ORDER_STATUSES.has(o.status));
  if (open.length > 0)
    blockers.push({
      kind: 'open_order',
      message: `Commande${open.length > 1 ? 's' : ''} en cours (${open
        .slice(0, 3)
        .map((o) => o.orderNumber)
        .join(', ')}) : attendez la livraison ou demandez l’annulation à votre agence.`,
    });
  if ((db.carnets?.[userId] ?? []).some((c) => c.status === 'active' || c.status === 'completed'))
    blockers.push({
      kind: 'active_carnet',
      message: 'Vous avez un carnet en cours ou un pack à retirer : soldez-le et retirez le pack, ou abandonnez le carnet.',
    });
  return blockers;
}

export function getMockDeletionCheck(signal?: AbortSignal): Promise<AccountDeletionCheck> {
  return withRetry(
    () =>
      withAuth((token) =>
        simulate(AccountDeletionCheck, async () => {
          const user = await requireUser(token);
          const db = await loadDb();
          const now = Date.now();
          const blockers = blockersOf(db, user.id, now);
          return {
            canDelete: blockers.length === 0,
            blockers,
            storeCredit: creditBalance(db, user.id),
            points: loyaltyOf(db, user.id, now).balance,
          };
        }),
      ),
    { canRetry: true, signal },
  );
}

export function deleteMockAccount(): Promise<AccountDeleted> {
  return withAuth((token) =>
    simulate(AccountDeleted, async () => {
      const user = await requireUser(token);
      const db = await loadDb();
      const blockers = blockersOf(db, user.id, Date.now());
      if (blockers.length > 0) throw mockError('VALIDATION_ERROR', `Suppression impossible pour le moment. ${blockers.map((b) => b.message).join(' ')}`, 422, { blockers });
      eraseMockAccount(db, user.id);
      await saveDb(db);
      return { deleted: true as const };
    }),
  );
}

/** Efface les données du client ; commandes, carnets, crédit et avoir sont gardés (comme le serveur). */
export function eraseMockAccount(db: MockDb, id: string): void {
  const drop = <T,>(record: Record<string, T> | undefined) => {
    if (record) delete record[id];
  };
  // Le numéro redevient libre : une nouvelle connexion crée un compte neuf.
  drop(db.users);
  drop(db.refreshNonces);
  drop(db.carts);
  drop(db.addresses);
  drop(db.favorites);
  drop(db.lists);
  drop(db.kyc);
  drop(db.notificationsRead);
  drop(db.loyalty);
}
