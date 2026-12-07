import { formatFCFA, formatPhone, type Order, type UserProfile } from '@afrisime/shared';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatSlotHours } from '@/lib/dates';
import { paymentMethodLabels } from './status';

/** Document produit selon l'état de la commande : seul un paiement confirmé par le serveur donne un reçu. */
export type ReceiptKind = 'paid' | 'refunded' | 'cancelled' | 'unpaid';

export function receiptKind(order: Order): ReceiptKind {
  if (order.payment.status === 'refunded' || order.status === 'refunded') return 'refunded';
  if (order.status === 'cancelled') return 'cancelled';
  if (order.payment.status === 'succeeded') return 'paid';
  return 'unpaid';
}

const TITLES: Record<ReceiptKind, string> = {
  paid: 'Reçu de paiement',
  refunded: 'Reçu · commande remboursée',
  cancelled: 'Récapitulatif · commande annulée',
  unpaid: 'Récapitulatif de commande',
};

const NOTICES: Record<ReceiptKind, string | null> = {
  paid: null,
  refunded: 'Cette commande a été remboursée.',
  cancelled: 'Cette commande a été annulée. Ce document n’est pas un reçu.',
  unpaid: 'Paiement non encore reçu. Ce document n’est pas un reçu.',
};

/** Libellé du bouton dans le détail de la commande. */
export const receiptButtonLabel = (order: Order) =>
  receiptKind(order) === 'paid' || receiptKind(order) === 'refunded' ? 'Télécharger le reçu (PDF)' : 'Récapitulatif (PDF)';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Lome' }).format(new Date(iso));
const day = (iso: string) =>
  new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Lome' }).format(new Date(iso));

function customerName(c: Pick<UserProfile, 'firstName' | 'lastName'> | null) {
  return [c?.firstName, c?.lastName].filter(Boolean).join(' ');
}

/** HTML du document : uniquement des données renvoyées par le serveur, aucune image (rendu identique hors ligne). */
export function receiptHtml(
  order: Order,
  customer: Pick<UserProfile, 'firstName' | 'lastName' | 'phone' | 'email'> | null,
  generatedAt: Date = new Date(),
): string {
  const kind = receiptKind(order);
  const notice = NOTICES[kind];
  const row = (label: string, value: string, cls = '') =>
    `<tr class="${cls}"><td>${esc(label)}</td><td class="num">${esc(value)}</td></tr>`;

  const lines = order.lines
    .filter((l) => l.quantity > 0)
    .map(
      (l) => `<tr>
        <td><strong>${esc(l.productName)}</strong><br><span class="muted">${esc(l.variantLabel)}</span></td>
        <td class="num">${l.pricing === 'amount' ? '1' : l.quantity}</td>
        <td class="num">${l.pricing === 'amount' ? 'Au montant' : l.unitPrice === null ? '—' : esc(formatFCFA(l.unitPrice))}</td>
        <td class="num">${esc(formatFCFA(l.lineTotal))}</td>
      </tr>`,
    )
    .join('');

  const discountLabel = order.promoCode
    ? `Code promo ${order.promoCode}`
    : order.total === order.deliveryFee && order.discountTotal === order.subtotal
      ? 'Payé par votre carnet'
      : 'Remises';

  const totals = [
    row('Sous-total', formatFCFA(order.subtotal)),
    order.fulfillment === 'delivery'
      ? row('Livraison', order.deliveryFee === 0 ? 'Offerte' : formatFCFA(order.deliveryFee))
      : '',
    order.discountTotal > 0 ? row(discountLabel, `-${formatFCFA(order.discountTotal)}`) : '',
    order.deliveryBonus > 0 ? row('Bonus Mobile Money (livraison)', `-${formatFCFA(order.deliveryBonus)}`) : '',
    order.storeCreditUsed > 0 ? row('Avoir utilisé', `-${formatFCFA(order.storeCreditUsed)}`) : '',
    row(kind === 'paid' ? 'Total payé' : 'Total', formatFCFA(order.total), 'total'),
  ].join('');

  const name = customerName(customer);
  const payment =
    kind === 'paid' && order.payment.paidAt
      ? `${paymentMethodLabels[order.payment.method]} · payé le ${dateTime(order.payment.paidAt)}`
      : paymentMethodLabels[order.payment.method];

  return `<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  @page { margin: 18mm 14mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1a1f1c; font-size: 12px; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0f3d2e; padding-bottom: 12px; }
  .brand { color: #0f3d2e; font-size: 22px; font-weight: 800; letter-spacing: .5px; }
  .muted { color: #5f6b65; }
  h1 { font-size: 16px; margin: 0 0 4px; text-align: right; }
  .notice { margin: 14px 0 0; padding: 8px 10px; border-radius: 6px; background: #fff4e0; color: #8a5300; font-weight: 600; }
  .meta { display: flex; gap: 24px; margin: 16px 0; }
  .meta div { flex: 1; }
  .label { font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #5f6b65; margin-bottom: 2px; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .6px; color: #5f6b65; border-bottom: 1px solid #d9dfdb; padding: 6px 4px; }
  td { padding: 7px 4px; border-bottom: 1px solid #eef1ef; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .totals { width: 60%; margin: 12px 0 0 auto; }
  .totals td { border: none; padding: 4px; }
  .totals .total td { border-top: 2px solid #0f3d2e; font-size: 15px; font-weight: 800; padding-top: 8px; }
  footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #d9dfdb; font-size: 10px; color: #5f6b65; }
</style></head>
<body>
  <header>
    <div>
      <div class="brand">AfriSime</div>
      <div class="muted">Virtual Market · Lomé, Togo</div>
    </div>
    <div>
      <h1>${esc(TITLES[kind])}</h1>
      <div class="muted" style="text-align:right">N° ${esc(order.orderNumber)}<br>Commandé le ${esc(dateTime(order.createdAt))}</div>
    </div>
  </header>
  ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
  <section class="meta">
    <div>
      <div class="label">Client</div>
      ${name ? `<strong>${esc(name)}</strong><br>` : ''}
      ${customer?.phone ? `${esc(formatPhone(customer.phone))}<br>` : ''}
      ${customer?.email ? esc(customer.email) : ''}
    </div>
    <div>
      <div class="label">${order.fulfillment === 'delivery' ? 'Livraison' : 'Retrait'}</div>
      ${esc(order.fulfillmentSummary)}<br>
      <span class="muted">${esc(day(order.slot.start))} · ${esc(formatSlotHours(order.slot.start, order.slot.end))}</span>
    </div>
    <div>
      <div class="label">Paiement</div>
      ${esc(payment)}
    </div>
  </section>
  <table>
    <thead><tr><th>Article</th><th class="num">Qté</th><th class="num">Prix unitaire</th><th class="num">Montant</th></tr></thead>
    <tbody>${lines}</tbody>
  </table>
  <table class="totals"><tbody>${totals}</tbody></table>
  <footer>
    Montants en francs CFA (XOF). Document généré le ${esc(dateTime(generatedAt.toISOString()))} depuis l’application AfriSime.
    Pour toute question, contactez votre agence en citant le numéro ${esc(order.orderNumber)}.
  </footer>
</body></html>`;
}

/** Génère le PDF sur le téléphone et ouvre le partage (WhatsApp, e-mail, Fichiers…). */
export async function shareReceipt(order: Order, customer: Parameters<typeof receiptHtml>[1]): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: receiptHtml(order, customer), width: 595, height: 842 });
  const prefix = receiptKind(order) === 'paid' || receiptKind(order) === 'refunded' ? 'recu' : 'recapitulatif';
  const named = new File(Paths.cache, `${prefix}-${order.orderNumber}.pdf`);
  if (named.exists) named.delete();
  const generated = new File(uri);
  generated.move(named);
  if (!(await Sharing.isAvailableAsync())) {
    // Sans partage possible : ouvrir la boîte d'impression (qui propose aussi « Enregistrer en PDF »).
    await Print.printAsync({ uri: named.uri });
    return;
  }
  await Sharing.shareAsync(named.uri, {
    mimeType: 'application/pdf',
    UTI: 'com.adobe.pdf',
    dialogTitle: `Commande ${order.orderNumber}`,
  });
}
