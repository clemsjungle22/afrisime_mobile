import { formatFCFA, MARKET_QUICK_AMOUNTS, MARKET_STEP, marketAmountError } from '@afrisime/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { BottomSheet, Button, Chip, Text, TextField } from '@/components/ui';
import { useTheme } from '@/theme';

type Props = {
  visible: boolean;
  /** Produit, ex. « Gombo ». */
  name: string;
  /** Ce que le client reçoit, ex. « le tas » (vide si non précisé). */
  unitHint: string;
  minAmount: number;
  /** Montant déjà au panier (modification), sinon vide. */
  initialAmount?: number;
  confirmLabel: string;
  onConfirm: (amount: number) => void;
  onClose: () => void;
};

/**
 * Comme au marché : « je veux du gombo pour 200 F ». Le client tape son montant ou touche un
 * montant rapide ; minimum du produit et multiples de 25 F vérifiés avant l'ajout (le serveur
 * recalcule de toute façon la ligne).
 */
export function MarketAmountSheet({ visible, name, unitHint, minAmount, initialAmount, confirmLabel, onConfirm, onClose }: Props) {
  const theme = useTheme();
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);

  // Chaque ouverture repart du montant au panier (ou de rien) : ajusté pendant le rendu, pas dans un effet.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setText(initialAmount ? String(initialAmount) : '');
      setTouched(false);
    }
  }

  const amount = Number(text.replace(/\D/g, ''));
  const error = marketAmountError(amount, minAmount);
  const quick = MARKET_QUICK_AMOUNTS.filter((a) => a >= minAmount);

  const confirm = () => {
    setTouched(true);
    if (!error) onConfirm(amount);
  };

  return (
    <BottomSheet
      visible={visible}
      title={name}
      onClose={onClose}
      footer={
        <Button
          label={!error ? `${confirmLabel} · ${formatFCFA(amount)}` : confirmLabel}
          size="lg"
          fullWidth
          onPress={confirm}
        />
      }
    >
      <View style={{ gap: theme.spacing.lg, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.md }}>
        <Text color="textMuted">
          Comme au marché : dites pour combien vous en voulez
          {unitHint ? ` (vendu ${unitHint})` : ''}. Minimum {formatFCFA(minAmount)}, par multiples de {MARKET_STEP} F.
        </Text>
        <TextField
          label="Je veux en acheter pour"
          value={text}
          onChangeText={(v) => setText(v.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          placeholder={`Ex. ${Math.max(minAmount, 200)}`}
          returnKeyType="done"
          onSubmitEditing={confirm}
          hint="Montant en FCFA"
          error={touched || text.length >= 2 ? (text ? (error ?? undefined) : undefined) : undefined}
          accessibilityLabel={`Montant pour ${name}, en francs CFA`}
        />
        {quick.length > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
            {quick.map((a) => (
              <Chip key={a} label={formatFCFA(a)} selected={amount === a} role="checkbox" onPress={() => setText(String(a))} />
            ))}
          </View>
        ) : null}
      </View>
    </BottomSheet>
  );
}
