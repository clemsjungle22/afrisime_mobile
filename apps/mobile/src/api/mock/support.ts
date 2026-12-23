import { mockOnboardingOptions } from '@afrisime/fixtures';
import {
  CLAIM_MAX_PHOTOS,
  Claim,
  ClaimList,
  ClaimSubmitFields,
  SupportInfo,
  canClaimOrder,
  isClaimOpen,
} from '@afrisime/shared';
import type { SupportApi } from '@/features/support/api';
import { withAuth, withRetry } from '../client';
import { requireUser } from './authServer';
import { loadDb, saveDb } from './db';
import { mockError, simulate } from './simulate';

/**
 * Support du mode démo : mêmes règles que le serveur. Sans équipe, une réclamation reste « envoyée ».
 * Le numéro de démonstration est fictif.
 */

const DEMO_FAQ = [
  {
    id: 'delais',
    question: 'Quand vais-je recevoir ma commande ?',
    answer:
      'Vous choisissez le créneau de livraison ou de retrait au moment de commander. Vous êtes prévenu à chaque étape.',
  },
  {
    id: 'probleme',
    question: 'Un produit manque ou est abîmé, que faire ?',
    answer:
      'Ouvrez la commande et touchez « Signaler un problème ». Décrivez ce qui ne va pas et ajoutez des photos : l’équipe vous répond dans l’app.',
  },
];

export const mockSupportApi: SupportApi = {
  info(signal) {
    return withRetry(
      () =>
        withAuth(() =>
          simulate(SupportInfo, () => {
            const agency = mockOnboardingOptions.agencies.find((a) => a.isDefault);
            return {
              contact: {
                name: agency?.name ?? 'Service client AfriSime',
                phone: '+228 90 00 00 00',
                whatsapp: '22890000000',
                openingHours: agency?.openingHours ?? null,
                source: 'agency' as const,
              },
              faq: DEMO_FAQ,
              mobileMoney: true,
            };
          }),
        ),
      { canRetry: true, signal },
    );
  },
  claims(orderId, signal) {
    return withRetry(
      () =>
        withAuth((token) =>
          simulate(ClaimList, async () => {
            const user = await requireUser(token);
            const all = (await loadDb()).claims?.[user.id] ?? [];
            return { items: orderId ? all.filter((c) => c.orderId === orderId) : all };
          }),
        ),
      { canRetry: true, signal },
    );
  },
  submitClaim(input) {
    return withRetry(
      () =>
        withAuth((token) =>
          simulate(Claim, async () => {
            const user = await requireUser(token);
            const fields = ClaimSubmitFields.safeParse(input);
            if (!fields.success)
              throw mockError('VALIDATION_ERROR', fields.error.issues[0]?.message ?? 'Réclamation invalide.', 422);
            if (input.photos.length > CLAIM_MAX_PHOTOS)
              throw mockError('VALIDATION_ERROR', `${CLAIM_MAX_PHOTOS} photos au plus.`, 422);
            const db = await loadDb();
            const order = (db.orders[user.id] ?? []).find((o) => o.id === input.orderId);
            if (!order) throw mockError('NOT_FOUND', 'Commande introuvable.', 404);
            if (!canClaimOrder(order.status))
              throw mockError('VALIDATION_ERROR', 'Cette commande n’a pas été payée : aucune réclamation possible.', 422);
            const mine = db.claims?.[user.id] ?? [];
            if (mine.some((c) => c.orderId === order.id && isClaimOpen(c.status)))
              throw mockError(
                'VALIDATION_ERROR',
                'Une réclamation est déjà en cours pour cette commande : l’équipe vous répond bientôt.',
                422,
              );
            const now = new Date().toISOString();
            const claim: Claim = {
              id: `clm_demo_${Date.now()}`,
              orderId: order.id,
              orderNumber: order.orderNumber,
              reason: fields.data.reason,
              message: fields.data.message,
              photoCount: input.photos.length,
              status: 'open',
              response: null,
              createdAt: now,
              updatedAt: now,
            };
            await saveDb({ ...db, claims: { ...db.claims, [user.id]: [claim, ...mine] } });
            return claim;
          }),
        ),
      { canRetry: false },
    );
  },
};
