import { AccountDeleted, AccountDeletionCheck, DeleteAccountBody } from '@afrisime/shared';
import { request } from '@/api/client';
import { apiConfig } from '@/api/config';
import { deleteMockAccount, getMockDeletionCheck } from '@/api/mock/account';

/** Suppression de compte : le serveur vérifie les blocages (crédit, commande, carnet) et efface le profil. */
export type PrivacyApi = {
  getDeletionCheck(signal?: AbortSignal): Promise<AccountDeletionCheck>;
  deleteAccount(confirm: string): Promise<AccountDeleted>;
};

const httpPrivacyApi: PrivacyApi = {
  getDeletionCheck(signal) {
    return request('/v1/me/deletion', { schema: AccountDeletionCheck, signal });
  },
  deleteAccount(confirm) {
    return request('/v1/me/deletion', { method: 'POST', body: DeleteAccountBody.parse({ confirm }), schema: AccountDeleted });
  },
};

const mockPrivacyApi: PrivacyApi = {
  getDeletionCheck: getMockDeletionCheck,
  deleteAccount: (confirm) => {
    DeleteAccountBody.parse({ confirm });
    return deleteMockAccount();
  },
};

export const privacyApi: PrivacyApi = apiConfig.mock ? mockPrivacyApi : httpPrivacyApi;
