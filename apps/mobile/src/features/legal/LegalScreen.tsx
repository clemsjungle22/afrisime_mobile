import { LEGAL_DOCUMENTS, type LegalBlock, type LegalDocumentSlug } from '@afrisime/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Screen, Text } from '@/components/ui';
import { useTheme } from '@/theme';

const isSlug = (v: unknown): v is LegalDocumentSlug => typeof v === 'string' && v in LEGAL_DOCUMENTS;

/** Conditions générales et politique de confidentialité (texte partagé avec les pages web publiques). */
export function LegalScreen() {
  const theme = useTheme();
  const { doc } = useLocalSearchParams<{ doc: string }>();
  const page = LEGAL_DOCUMENTS[isSlug(doc) ? doc : 'cgu'];
  const other = LEGAL_DOCUMENTS[page.slug === 'cgu' ? 'confidentialite' : 'cgu'];

  return (
    <Screen scroll edges={['bottom']}>
      <Stack.Screen options={{ headerShown: true, title: page.shortTitle }} />
      <View style={{ gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.xs }}>
          <Text variant="title" accessibilityRole="header">
            {page.title}
          </Text>
          <Text variant="caption" color="textMuted">
            Mise à jour : {page.updatedAt}
          </Text>
        </View>
        {page.intro.map((p, i) => (
          <Text key={i} selectable>
            {p}
          </Text>
        ))}
        {page.sections.map((section) => (
          <View key={section.title} style={{ gap: theme.spacing.sm }}>
            <Text variant="subtitle" accessibilityRole="header">
              {section.title}
            </Text>
            {section.blocks.map((block, i) => (
              <Block key={i} block={block} />
            ))}
          </View>
        ))}
        <Text
          variant="bodyStrong"
          color="primary"
          accessibilityRole="link"
          onPress={() => router.setParams({ doc: other.slug })}
          style={{ marginTop: theme.spacing.md }}
        >
          Lire aussi : {other.title}
        </Text>
      </View>
    </Screen>
  );
}

function Block({ block }: { block: LegalBlock }) {
  const theme = useTheme();
  if (typeof block === 'string') return <Text selectable>{block}</Text>;
  return (
    <View style={{ gap: theme.spacing.xs }}>
      {block.list.map((item) => (
        <View key={item} style={{ flexDirection: 'row', gap: theme.spacing.sm, paddingLeft: theme.spacing.xs }}>
          <Text color="textMuted">•</Text>
          <Text selectable style={{ flex: 1 }}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}
