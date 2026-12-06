import { PRIVACY } from '@afrisime/shared';
import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal-document';

export const metadata: Metadata = {
  title: { absolute: `${PRIVACY.title} · AfriSime` },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return <LegalDocumentView doc={PRIVACY} />;
}
