import { env } from './env';
import { ApiError } from './http/errors';
import { log } from './log';

/** Envoi de SMS derrière une interface : le fournisseur réel se branche ici sans toucher au reste. */
export interface SmsSender {
  send(to: string, text: string): Promise<void>;
}

/** Développement : le message s'affiche dans le terminal du serveur, rien n'est envoyé. */
const consoleSender: SmsSender = {
  async send(to, text) {
    console.warn(`\n📱 SMS (simulé) pour ${to} : ${text}\n`);
  },
};

/** Aucun fournisseur branché. Les SMS ne partent pas, un avertissement est loggé. */
const disabledSender: SmsSender = {
  async send(to) {
    log.warn('SMS non envoyé : aucun fournisseur configuré (SMS_PROVIDER=disabled)', { to: maskPhone(to) });
  },
};

/** Le SMS n'a pas pu partir : le client peut redemander un code tout de suite. */
export const smsUnavailable = () =>
  new ApiError('SMS_UNAVAILABLE', "Le SMS n'a pas pu être envoyé. Réessayez dans un instant.", undefined, 503);

/** Statuts KING SMS PRO d'un message refusé (les autres : accepté, en file, livré…). */
const KINGSMS_REJECTED = new Set(['ERD', 'EXP', 'BLO', 'NSF', 'INV']);
const KINGSMS_TIMEOUT_MS = 10_000;
const KINGSMS_ATTEMPTS = 2;

type KingSmsConfig = { apiUrl: string; apiKey: string; clientId: string; sender: string };

/** Échec de l'appel : `retry` si un nouvel essai a une chance de passer (réseau, 429, 5xx). */
class KingSmsError extends Error {
  constructor(
    readonly reason: string,
    readonly retry: boolean,
  ) {
    super(reason);
  }
}

/**
 * KING SMS PRO (POST /sms/send). Numéro au format international sans « + » (22890123456).
 * Un nouvel essai seulement si le réseau ou le fournisseur a flanché : jamais après un refus
 * (solde insuffisant, numéro bloqué…), pour ne pas envoyer deux fois le même code.
 */
export function kingSmsSender(config: KingSmsConfig, fetchImpl: typeof fetch = fetch): SmsSender {
  const url = `${config.apiUrl.replace(/\/+$/, '')}/sms/send`;

  const attempt = async (to: string, text: string) => {
    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          APIKEY: config.apiKey,
          CLIENTID: config.clientId,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ from: config.sender, to: to.replace(/^\+/, ''), message: text, type: 0 }),
        signal: AbortSignal.timeout(KINGSMS_TIMEOUT_MS),
      });
    } catch (error) {
      throw new KingSmsError(error instanceof Error && error.name === 'TimeoutError' ? 'délai dépassé' : 'réseau', true);
    }
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    if (!response.ok) {
      const code = typeof body?.code === 'string' ? body.code : '';
      throw new KingSmsError(`HTTP ${response.status}${code ? ` ${code}` : ''}`, response.status === 429 || response.status >= 500);
    }
    // Format par lots (201) : { successful_sends: [...], failed_sends: [{ contact, error }], ... }.
    if (Array.isArray(body?.failed_sends) || Array.isArray(body?.successful_sends)) {
      const ok = Array.isArray(body?.successful_sends) ? (body.successful_sends as Record<string, unknown>[]) : [];
      const failed = Array.isArray(body?.failed_sends) ? (body.failed_sends as Record<string, unknown>[]) : [];
      if (ok.length === 0) {
        const why = typeof failed[0]?.error === 'string' ? failed[0].error : 'aucun envoi réussi';
        throw new KingSmsError(`refusé : ${why}`, false);
      }
      const first = ok[0]!;
      const id = first.messageId ?? first.message_id ?? first.id;
      return {
        messageId: typeof id === 'string' || typeof id === 'number' ? String(id) : null,
        status: typeof first.status === 'string' ? first.status : 'ok',
      };
    }
    const status = typeof body?.status === 'string' ? body.status : '';
    if (KINGSMS_REJECTED.has(status)) throw new KingSmsError(`statut ${status}`, false);
    return { messageId: typeof body?.messageId === 'string' ? body.messageId : null, status };
  };

  return {
    async send(to, text) {
      for (let n = 1; ; n++) {
        try {
          const sent = await attempt(to, text);
          log.info('SMS envoyé (KING SMS PRO)', { to: maskPhone(to), ...sent });
          return;
        } catch (error) {
          const e = error instanceof KingSmsError ? error : new KingSmsError('réponse illisible', false);
          if (e.retry && n < KINGSMS_ATTEMPTS) continue;
          // Ni le texte (il contient le code) ni la clé ne sont journalisés.
          log.error('SMS non envoyé (KING SMS PRO)', { to: maskPhone(to), reason: e.reason, attempts: n });
          throw smsUnavailable();
        }
      }
    },
  };
}

/** +22890123456 → +228•••••456 : assez pour retrouver un client, sans exposer le numéro. */
export function maskPhone(phone: string): string {
  return phone.length > 7 ? `${phone.slice(0, 4)}•••••${phone.slice(-3)}` : '•••';
}

let override: SmsSender | null = null;

/** Tests : capture les SMS au lieu de les afficher. */
export function setSmsSender(sender: SmsSender | null) {
  override = sender;
}

export function smsSender(): SmsSender {
  if (override) return override;
  const e = env();
  switch (e.SMS_PROVIDER) {
    case 'console':
      return consoleSender;
    case 'kingsms':
      return kingSmsSender({
        apiUrl: e.KINGSMS_API_URL,
        // Présence vérifiée au démarrage (env.ts).
        apiKey: e.KINGSMS_API_KEY ?? '',
        clientId: e.KINGSMS_CLIENT_ID ?? '',
        sender: e.KINGSMS_SENDER,
      });
    case 'disabled':
      return disabledSender;
  }
}

export function otpMessage(code: string): string {
  log.debug('SMS de connexion préparé'); // le code n'est jamais journalisé
  return `AfriSime : votre code de connexion est ${code}. Il expire dans 5 minutes. Ne le partagez avec personne.`;
}
