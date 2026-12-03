import { router, Stack, useLocalSearchParams } from 'expo-router';
import { EmptyState } from '@/components/ui';

const DOCS = {
  cgu: { title: 'Conditions générales', text: 'Les conditions générales d’utilisation d’AfriSime seront bientôt disponibles ici.' },
  confidentialite: { title: 'Confidentialité', text: 'La politique de confidentialité d’AfriSime sera bientôt disponible ici.' },
} as const;
type Doc = keyof typeof DOCS;

/** Documents légaux, affichés dans l'app (texte en cours de rédaction). */
export function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const page = DOCS[(doc in DOCS ? doc : 'cgu') as Doc];
  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: page.title }} />
      <EmptyState
        icon="document-text-outline"
        title="Document en cours de rédaction"
        description={`${page.text} Pour toute question, adressez-vous à votre agence.`}
        actionLabel="Retour"
        onAction={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    </>
  );
}
