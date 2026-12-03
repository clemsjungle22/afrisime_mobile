import { Claim, ClaimList, type ClaimReason, SupportInfo } from '@afrisime/shared';
import { File } from 'expo-file-system';
import { request, uploadForm } from '@/api/client';
import { apiConfig } from '@/api/config';
import { mockSupportApi } from '@/api/mock/support';
import { shrinkPhoto } from '@/lib/photos';

export type ClaimPhotoFile = { uri: string; mimeType?: string | null };

export type ClaimSubmission = {
  orderId: string;
  reason: ClaimReason;
  message: string;
  photos: ClaimPhotoFile[];
};

/** Aide (contact, FAQ) et réclamations sur une commande. */
export type SupportApi = {
  info(signal?: AbortSignal): Promise<SupportInfo>;
  claims(orderId: string | undefined, signal?: AbortSignal): Promise<ClaimList>;
  submitClaim(input: ClaimSubmission): Promise<Claim>;
};

const httpSupportApi: SupportApi = {
  info(signal) {
    return request('/v1/support', { schema: SupportInfo, signal });
  },
  claims(orderId, signal) {
    return request('/v1/me/claims', { schema: ClaimList, signal, query: orderId ? { orderId } : undefined });
  },
  async submitClaim(input) {
    const form = new FormData();
    form.append('orderId', input.orderId);
    form.append('reason', input.reason);
    form.append('message', input.message.trim());
    // Comme pour le KYC : fetch d'Expo attend des File, pas l'ancien format { uri, name, type }.
    for (const photo of input.photos) form.append('photos', new File(await shrinkPhoto(photo.uri)));
    return uploadForm('/v1/me/claims', form, Claim);
  },
};

export const supportApi: SupportApi = apiConfig.mock ? mockSupportApi : httpSupportApi;
