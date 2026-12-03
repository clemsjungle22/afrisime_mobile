import { type KycDocType, type KycPhoto, KycState } from '@afrisime/shared';
import { File } from 'expo-file-system';
import { request, uploadForm } from '@/api/client';
import { apiConfig } from '@/api/config';
import { mockKycApi } from '@/api/mock/kyc';
import { shrinkPhoto } from '@/lib/photos';

export type KycPhotoFile = { uri: string; mimeType?: string | null };

export type KycSubmission = {
  docType: KycDocType;
  docNumber: string;
  photos: Partial<Record<KycPhoto, KycPhotoFile>>;
};

/** Vérification d'identité (au-delà d'un seuil d'achats sur 30 jours). */
export type KycApi = {
  get(signal?: AbortSignal): Promise<KycState>;
  submit(input: KycSubmission): Promise<KycState>;
};

const httpKycApi: KycApi = {
  get(signal) {
    return request('/v1/me/kyc', { schema: KycState, signal });
  },
  async submit(input) {
    const form = new FormData();
    form.append('docType', input.docType);
    form.append('docNumber', input.docNumber.trim());
    for (const [kind, file] of Object.entries(input.photos)) {
      if (!file) continue;
      // fetch d'Expo (global depuis le SDK 57+) n'accepte pas l'ancien format React Native { uri, name, type } :
      // il faut un File (nom, type MIME et contenu lus sur le téléphone), sinon l'envoi échoue avant de partir.
      form.append(kind, new File(await shrinkPhoto(file.uri)));
    }
    return uploadForm('/v1/me/kyc', form, KycState);
  },
};

export const kycApi: KycApi = apiConfig.mock ? mockKycApi : httpKycApi;
