import { TERMS } from '@afrisime/shared';
import type { Metadata } from 'next';
import { LegalDocumentView } from '@/components/legal-document';

export const metadata: Metadata = {
  title: { absolute: `${TERMS.title} · AfriSime` },
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return <LegalDocumentView doc={TERMS} />;
}
