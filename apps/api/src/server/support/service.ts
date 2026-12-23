import {
  type AdminClaimDetail,
  type AdminClaimFilter,
  type AdminClaimList,
  type AdminClaimListQuery,
  type AdminClaimRow,
  type AdminClaimUpdateBody,
  type AdminRole,
  AdminSupportSettings,
  CLAIM_MAX_BYTES,
  CLAIM_MAX_PHOTOS,
  CLAIM_REASON_LABELS,
  type Claim,
  type ClaimReason,
  type ClaimStatus,
  ClaimSubmitFields,
  type OrderStatus,
  type SupportContact,
  type SupportInfo,
  canClaimOrder,
  isClaimOpen,
} from '@afrisime/shared';
import { and, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { type AdminContext, adminAudit } from '../admin/auth';
import { decodeCursor, encodeCursor } from '../catalog/service';
import type { Db } from '../db/client';
import * as s from '../db/schema';
import { ApiError } from '../http/errors';
import { newId } from '../ids';
import { signedPhotoUrl, storePrivatePhoto } from '../kyc/service';
import { mobileMoneyEnabled } from '../payments/provider';
import { notify } from '../notifications/service';

/**
 * Support client : contact de l'agence du client (repli : numéro central des paramètres), questions
 * fréquentes, et réclamations sur une commande traitées par l'équipe.
 */

/** Lecture des réclamations. */
export const CLAIM_VIEW_ROLES: readonly AdminRole[] = ['admin', 'orders', 'support', 'readonly'];
/** Traitement des réclamations (statut, réponse au client). */
export const CLAIM_HANDLE_ROLES: readonly AdminRole[] = ['admin', 'orders', 'support'];

export const SUPPORT_SETTINGS_KEY = 'support.settings';

const PAGE = 50;

const invalid = (message: string, field?: string) =>
  new ApiError('VALIDATION_ERROR', message, field ? { field } : undefined, 422);
const notFound = () => new ApiError('NOT_FOUND', 'Réclamation introuvable.');

// ─── Contact et FAQ ──────────────────────────────────────────────────────────

const MOMO_ANSWER =
  'Par Mobile Money (Flooz, Mixx by Yas) depuis l’app. Selon votre zone et le montant, le paiement à la livraison peut aussi être proposé.';
/** Remplace MOMO_ANSWER tant que le Mobile Money est fermé (une réponse écrite par l'équipe n'est jamais modifiée). */
const CASH_ANSWER =
  'En espèces : au moment du retrait dans votre agence, ou au livreur selon votre zone et le montant.';

/** Valeurs proposées tant que l'équipe n'a rien réglé. */
export const DEFAULT_SUPPORT_SETTINGS: AdminSupportSettings = {
  contact: { name: 'Service client AfriSime', phone: null, whatsapp: null, openingHours: null },
  faq: [
    {
      id: 'delais',
      question: 'Quand vais-je recevoir ma commande ?',
      answer:
        'Vous choisissez le créneau de livraison ou de retrait au moment de commander. Vous êtes prévenu à chaque étape : préparation, départ du livreur, commande prête en agence.',
    },
    {
      id: 'paiement',
      question: 'Comment payer ?',
      answer: MOMO_ANSWER,
    },
    {
      id: 'annuler',
      question: 'Puis-je annuler une commande ?',
      answer:
        'Oui, tant qu’elle n’est pas en préparation : ouvrez la commande et touchez « Annuler ». Au-delà, contactez votre agence.',
    },
    {
      id: 'probleme',
      question: 'Un produit manque ou est abîmé, que faire ?',
      answer:
        'Ouvrez la commande et touchez « Signaler un problème ». Décrivez ce qui ne va pas et ajoutez des photos : l’équipe vous répond dans l’app.',
    },
    {
      id: 'carnet',
      question: 'Comment fonctionne le carnet ?',
      answer:
        'Choisissez un Pack Famille, cotisez à votre rythme, et récupérez vos produits une fois le carnet complet.',
    },
  ],
};

export async function getSupportSettings(db: Db): Promise<AdminSupportSettings> {
  const [row] = await db
    .select({ value: s.appSettings.value })
    .from(s.appSettings)
    .where(eq(s.appSettings.key, SUPPORT_SETTINGS_KEY));
  const parsed = AdminSupportSettings.safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_SUPPORT_SETTINGS;
}

export async function saveSupportSettings(
  db: Db,
  ctx: AdminContext,
  body: AdminSupportSettings,
): Promise<AdminSupportSettings> {
  const ids = new Set(body.faq.map((f) => f.id));
  if (ids.size !== body.faq.length) throw invalid('Deux questions ont le même identifiant.', 'faq');
  const before = await getSupportSettings(db);
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx
      .insert(s.appSettings)
      .values({
        key: SUPPORT_SETTINGS_KEY,
        value: body,
        description: 'Support : numéro central (si l’agence n’en a pas) et questions fréquentes',
      })
      .onConflictDoUpdate({
        target: s.appSettings.key,
        set: { value: body, updatedAt: new Date() },
      });
    await adminAudit(tx, {
      actorId: ctx.admin.id,
      action: 'settings.support_updated',
      entity: 'settings',
      entityId: SUPPORT_SETTINGS_KEY,
      before,
      after: body,
    });
  });
  return getSupportSettings(db);
}

/** Numéro WhatsApp : chiffres seulement, indicatif du Togo ajouté à un numéro local à 8 chiffres. */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '').replace(/^00/, '');
  if (digits.length === 8) return `228${digits}`;
  return digits.length >= 8 ? digits : null;
}

/**
 * Contact du client : son agence si elle a un numéro, sinon l'agence par défaut, sinon le numéro
 * central réglé par l'équipe ; null si aucun numéro n'est connu.
 */
export async function getSupportInfo(db: Db, customerId: string | null): Promise<SupportInfo> {
  const settings = await getSupportSettings(db);
  let agencyId: string | null = null;
  if (customerId) {
    const [c] = await db
      .select({ agencyId: s.customers.agencyId })
      .from(s.customers)
      .where(eq(s.customers.id, customerId));
    agencyId = c?.agencyId ?? null;
  }
  const agencies = await db
    .select()
    .from(s.agencies)
    .where(eq(s.agencies.isActive, true));
  const agency =
    (agencyId ? agencies.find((a) => a.id === agencyId && a.phone) : undefined) ??
    agencies.find((a) => a.isDefault && a.phone);

  let contact: SupportContact | null = null;
  if (agency?.phone) {
    contact = {
      name: agency.name,
      phone: agency.phone,
      whatsapp: whatsappNumber(agency.phone),
      openingHours: agency.openingHours,
      source: 'agency',
    };
  } else if (settings.contact.phone || settings.contact.whatsapp) {
    contact = {
      name: settings.contact.name,
      phone: settings.contact.phone,
      whatsapp: whatsappNumber(settings.contact.whatsapp ?? settings.contact.phone),
      openingHours: settings.contact.openingHours,
      source: 'central',
    };
  }
  const mobileMoney = mobileMoneyEnabled();
  const faq = mobileMoney
    ? settings.faq
    : settings.faq.map((f) => (f.answer === MOMO_ANSWER ? { ...f, answer: CASH_ANSWER } : f));
  return { contact, faq, mobileMoney };
}

// ─── Réclamations du client ──────────────────────────────────────────────────

type ClaimRow = typeof s.supportClaims.$inferSelect;

const photoKeys = (row: Pick<ClaimRow, 'photos'>) =>
  Array.isArray(row.photos) ? (row.photos as string[]) : [];

function toClaim(row: ClaimRow, orderNumber: string): Claim {
  return {
    id: row.id,
    orderId: row.orderId,
    orderNumber,
    reason: row.reason as ClaimReason,
    message: row.message,
    photoCount: photoKeys(row).length,
    status: row.status as ClaimStatus,
    response: row.response,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listClaims(
  db: Db,
  customerId: string,
  orderId?: string,
): Promise<{ items: Claim[] }> {
  const rows = await db
    .select({ claim: s.supportClaims, orderNumber: s.orders.orderNumber })
    .from(s.supportClaims)
    .innerJoin(s.orders, eq(s.orders.id, s.supportClaims.orderId))
    .where(
      and(
        eq(s.supportClaims.customerId, customerId),
        orderId ? eq(s.supportClaims.orderId, orderId) : undefined,
      ),
    )
    .orderBy(desc(s.supportClaims.createdAt))
    .limit(100);
  return { items: rows.map((r) => toClaim(r.claim, r.orderNumber)) };
}

/** Nouvelle réclamation (multipart : orderId, reason, message, photos ×3 au plus). */
export async function submitClaim(
  db: Db,
  customerId: string,
  req: Request,
  now = new Date(),
): Promise<Claim> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw invalid('Envoyez la réclamation dans un formulaire.');
  }
  const fields = ClaimSubmitFields.safeParse({
    orderId: form.get('orderId'),
    reason: form.get('reason'),
    message: form.get('message'),
  });
  if (!fields.success)
    throw invalid(
      fields.error.issues[0]?.message ?? 'Réclamation invalide.',
      String(fields.error.issues[0]?.path[0] ?? ''),
    );
  const { orderId, reason, message } = fields.data;

  const [order] = await db
    .select({ id: s.orders.id, orderNumber: s.orders.orderNumber, status: s.orders.status })
    .from(s.orders)
    .where(and(eq(s.orders.id, orderId), eq(s.orders.customerId, customerId)));
  if (!order) throw new ApiError('NOT_FOUND', 'Commande introuvable.');
  if (!canClaimOrder(order.status as OrderStatus))
    throw invalid('Cette commande n’a pas été payée : aucune réclamation possible.', 'orderId');

  const [pending] = await db
    .select({ id: s.supportClaims.id })
    .from(s.supportClaims)
    .where(
      and(
        eq(s.supportClaims.orderId, orderId),
        inArray(s.supportClaims.status, ['open', 'in_progress']),
      ),
    )
    .limit(1);
  if (pending)
    throw invalid(
      'Une réclamation est déjà en cours pour cette commande : l’équipe vous répond bientôt.',
      'orderId',
    );

  const files = form
    .getAll('photos')
    .filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > CLAIM_MAX_PHOTOS)
    throw invalid(`${CLAIM_MAX_PHOTOS} photos au plus.`, 'photos');
  if (files.some((f) => f.size > CLAIM_MAX_BYTES))
    throw invalid('Photo trop lourde (8 Mo maximum).', 'photos');
  const photos: string[] = [];
  for (const file of files) photos.push(await storePrivatePhoto(file, 'claims'));

  const id = newId('clm');
  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx.insert(s.supportClaims).values({
      id,
      customerId,
      orderId,
      reason,
      message,
      photos,
      createdAt: now,
      updatedAt: now,
    });
    await tx.insert(s.outbox).values({
      eventType: 'support.claim_created',
      aggregate: 'order',
      aggregateId: orderId,
      payload: { claimId: id, reason },
    });
  });
  const [row] = await db.select().from(s.supportClaims).where(eq(s.supportClaims.id, id));
  return toClaim(row!, order.orderNumber);
}

// ─── Équipe ──────────────────────────────────────────────────────────────────

const FILTER_STATUSES: Record<AdminClaimFilter, ClaimStatus[] | null> = {
  open: ['open'],
  in_progress: ['in_progress'],
  closed: ['resolved', 'rejected'],
  all: null,
};

const adminSelect = {
  claim: s.supportClaims,
  orderNumber: s.orders.orderNumber,
  firstName: s.customers.firstName,
  lastName: s.customers.lastName,
  customerPhone: s.customers.phone,
};

type AdminSelectRow = {
  claim: ClaimRow;
  orderNumber: string;
  firstName: string | null;
  lastName: string | null;
  customerPhone: string;
};

function toAdminRow(r: AdminSelectRow): AdminClaimRow {
  return {
    id: r.claim.id,
    orderId: r.claim.orderId,
    orderNumber: r.orderNumber,
    customerId: r.claim.customerId,
    customerName: [r.firstName, r.lastName].filter(Boolean).join(' ') || null,
    customerPhone: r.customerPhone,
    reason: r.claim.reason as ClaimReason,
    status: r.claim.status as ClaimStatus,
    photoCount: photoKeys(r.claim).length,
    createdAt: r.claim.createdAt.toISOString(),
    updatedAt: r.claim.updatedAt.toISOString(),
  };
}

export async function listAdminClaims(
  db: Db,
  query: AdminClaimListQuery,
): Promise<AdminClaimList> {
  const start = decodeCursor(query.cursor);
  const statuses = FILTER_STATUSES[query.filter];
  const [rows, grouped] = await Promise.all([
    db
      .select(adminSelect)
      .from(s.supportClaims)
      .innerJoin(s.orders, eq(s.orders.id, s.supportClaims.orderId))
      .innerJoin(s.customers, eq(s.customers.id, s.supportClaims.customerId))
      .where(statuses ? inArray(s.supportClaims.status, statuses) : undefined)
      // Les plus anciennes d'abord tant qu'elles sont à traiter ; les plus récentes ensuite.
      .orderBy(
        query.filter === 'open' || query.filter === 'in_progress'
          ? s.supportClaims.createdAt
          : desc(s.supportClaims.updatedAt),
        s.supportClaims.id,
      )
      .offset(start)
      .limit(PAGE + 1),
    db
      .select({ status: s.supportClaims.status, n: count() })
      .from(s.supportClaims)
      .groupBy(s.supportClaims.status),
  ]);
  const by = (st: ClaimStatus) => grouped.find((g) => g.status === st)?.n ?? 0;
  return {
    items: (rows as AdminSelectRow[]).slice(0, PAGE).map(toAdminRow),
    nextCursor: rows.length > PAGE ? encodeCursor(start + PAGE) : null,
    counts: {
      open: by('open'),
      in_progress: by('in_progress'),
      closed: by('resolved') + by('rejected'),
      all: grouped.reduce((sum, g) => sum + g.n, 0),
    },
  };
}

/** Réclamations ouvertes (pastille du menu du back-office). */
export async function countOpenClaims(db: Db): Promise<number> {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(s.supportClaims)
    .where(eq(s.supportClaims.status, 'open'));
  return Number(row?.n ?? 0);
}

export async function getAdminClaim(db: Db, id: string, now = new Date()): Promise<AdminClaimDetail> {
  const [r] = (await db
    .select(adminSelect)
    .from(s.supportClaims)
    .innerJoin(s.orders, eq(s.orders.id, s.supportClaims.orderId))
    .innerJoin(s.customers, eq(s.customers.id, s.supportClaims.customerId))
    .where(eq(s.supportClaims.id, id))) as AdminSelectRow[];
  if (!r) throw notFound();
  let handledBy: string | null = null;
  if (r.claim.handledBy) {
    const [a] = await db
      .select({ name: s.adminUsers.name })
      .from(s.adminUsers)
      .where(eq(s.adminUsers.id, r.claim.handledBy));
    handledBy = a?.name ?? null;
  }
  return {
    ...toAdminRow(r),
    message: r.claim.message,
    response: r.claim.response,
    handledBy,
    photos: photoKeys(r.claim).map((key) => signedPhotoUrl(key, now.getTime())),
  };
}

const NOTICE: Record<ClaimStatus, string> = {
  open: 'Votre réclamation a bien été reçue.',
  in_progress: 'L’équipe s’occupe de votre réclamation.',
  resolved: 'Votre réclamation est résolue.',
  rejected: 'Votre réclamation n’a pas été retenue.',
};

/** Statut et réponse de l'équipe ; le client est prévenu dès que l'un ou l'autre change. */
export async function updateClaim(
  db: Db,
  ctx: AdminContext,
  id: string,
  body: AdminClaimUpdateBody,
  ip: string | null,
  now = new Date(),
): Promise<AdminClaimDetail> {
  const [before] = await db
    .select({ claim: s.supportClaims, orderNumber: s.orders.orderNumber })
    .from(s.supportClaims)
    .innerJoin(s.orders, eq(s.orders.id, s.supportClaims.orderId))
    .where(eq(s.supportClaims.id, id));
  if (!before) throw notFound();
  const response = body.response?.trim() || null;
  const nextResponse = response ?? before.claim.response;
  const statusChanged = body.status !== before.claim.status;
  const responseChanged = nextResponse !== before.claim.response;
  if (!statusChanged && !responseChanged) return getAdminClaim(db, id, now);
  if (!isClaimOpen(before.claim.status as ClaimStatus) && !isClaimOpen(body.status) && statusChanged)
    throw invalid('Cette réclamation est déjà close : rouvrez-la d’abord.', 'status');

  await db.transaction(async (txn) => {
    const tx = txn as unknown as Db;
    await tx
      .update(s.supportClaims)
      .set({ status: body.status, response: nextResponse, handledBy: ctx.admin.id, updatedAt: now })
      .where(eq(s.supportClaims.id, id));
    const reasonLabel = CLAIM_REASON_LABELS[before.claim.reason as ClaimReason] ?? 'Réclamation';
    await notify(
      tx,
      before.claim.customerId,
      {
        // Type « commande » : les versions de l'app déjà installées ne connaissent que ceux-là.
        kind: 'order',
        title: `Réclamation · commande ${before.orderNumber}`,
        body: responseChanged && nextResponse
          ? `${NOTICE[body.status]} ${nextResponse}`
          : `${NOTICE[body.status]} (${reasonLabel.toLowerCase()})`,
        link: { type: 'order', orderId: before.claim.orderId },
      },
      now,
    );
    await adminAudit(tx, {
      actorId: ctx.admin.id,
      action: 'claim.updated',
      entity: 'claim',
      entityId: id,
      ip,
      before: { status: before.claim.status, response: before.claim.response },
      after: { status: body.status, response: nextResponse },
    });
  });
  return getAdminClaim(db, id, now);
}
