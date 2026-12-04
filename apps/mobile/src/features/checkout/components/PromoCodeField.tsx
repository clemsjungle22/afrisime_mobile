import Ionicons from '@expo/vector-icons/Ionicons';
import { type AppliedPromo, formatFCFA, PROMO_CODE_PATTERN } from '@afrisime/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

type Props = {
  /** Code envoyé au serveur (en attente de sa réponse, ou appliqué). */
  code: string | null;
  /** Réduction confirmée par le serveur pour ce code. */
  applied: AppliedPromo | null;
  /** Raison du refus du dernier code essayé. */
  error: string | null;
  checking: boolean;
  onApply: (code: string) => void;
  onRemove: () => void;
};

/** Saisie d'un code promo : le serveur le vérifie et calcule la réduction (affichée dans le total). */
export function PromoCodeField({ code, applied, error, checking, onApply, onRemove }: Props) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const normalized = text.trim().toUpperCase();
  const valid = PROMO_CODE_PATTERN.test(normalized);

  if (code && applied) {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          padding: theme.spacing.md,
          borderRadius: theme.radius.md,
          backgroundColor: theme.colors.successSoft,
        }}
      >
        <Ionicons name="pricetag" size={20} color={theme.colors.success} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">
            {applied.code} · -{applied.percent} %
          </Text>
          <Text variant="caption" color="textMuted">
            {formatFCFA(applied.discount)} de réduction
          </Text>
        </View>
        <Button
          label="Retirer"
          variant="ghost"
          onPress={() => {
            setText('');
            onRemove();
          }}
        />
      </View>
    );
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm }}>
      <View style={{ flex: 1 }}>
        <TextField
          label="Code promo"
          value={text}
          onChangeText={setText}
          placeholder="Ex. BIENVENUE10"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={20}
          returnKeyType="done"
          onSubmitEditing={() => valid && onApply(normalized)}
          error={error ?? undefined}
        />
      </View>
      <View style={{ paddingBottom: error ? 22 : 0 }}>
        <Button
          label="Appliquer"
          variant="secondary"
          disabled={!valid || checking}
          loading={checking}
          onPress={() => onApply(normalized)}
        />
      </View>
    </View>
  );
}
