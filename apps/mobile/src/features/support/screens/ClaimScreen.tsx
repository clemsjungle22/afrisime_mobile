import Ionicons from '@expo/vector-icons/Ionicons';
import { CLAIM_MAX_PHOTOS, CLAIM_REASON_LABELS, type ClaimReason } from '@afrisime/shared';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { isApiError } from '@/api/errors';
import { Button, PressableScale, RadioGroup, Text, TextField } from '@/components/ui';
import { haptics } from '@/lib/haptics';
import { showSnackbar } from '@/stores/snackbar';
import { useTheme } from '@/theme';
import type { ClaimPhotoFile } from '../api';
import { useSubmitClaim } from '../hooks';

const REASONS = Object.keys(CLAIM_REASON_LABELS) as ClaimReason[];
const MIN_MESSAGE = 10;

/** Signaler un problème sur une commande : motif, description, photos (facultatives). */
export function ClaimScreen() {
  const theme = useTheme();
  const { orderId = '', orderNumber } = useLocalSearchParams<{ orderId: string; orderNumber?: string }>();
  const submit = useSubmitClaim();
  const [reason, setReason] = useState<ClaimReason>('missing_item');
  const [message, setMessage] = useState('');
  const [photos, setPhotos] = useState<ClaimPhotoFile[]>([]);
  const ready = message.trim().length >= MIN_MESSAGE;

  const pick = async (source: 'camera' | 'library') => {
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(
        'Autorisation nécessaire',
        source === 'camera'
          ? 'Autorisez l’appareil photo dans les réglages du téléphone.'
          : 'Autorisez l’accès aux photos dans les réglages du téléphone.',
      );
      return;
    }
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const result =
      source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? null : result.assets[0];
    if (asset) setPhotos((p) => [...p, { uri: asset.uri, mimeType: asset.mimeType }].slice(0, CLAIM_MAX_PHOTOS));
  };

  const addPhoto = () =>
    Alert.alert('Ajouter une photo', 'D’où vient la photo ?', [
      { text: 'Prendre une photo', onPress: () => void pick('camera') },
      { text: 'Choisir dans la galerie', onPress: () => void pick('library') },
      { text: 'Annuler', style: 'cancel' },
    ]);

  const send = () =>
    submit.mutate(
      { orderId, reason, message, photos },
      {
        onSuccess: () => {
          haptics.success();
          showSnackbar({ message: 'Réclamation envoyée : votre agence vous répond dans l’app.' });
          router.back();
        },
        onError: (e) =>
          showSnackbar({
            message: isApiError(e) && !e.isNetwork ? e.message : 'Envoi impossible. Vérifiez votre connexion et réessayez.',
          }),
      },
    );

  return (
    <ScrollView
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.lg, paddingBottom: theme.spacing.xxl }}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen options={{ title: orderNumber ? `Problème · ${orderNumber}` : 'Signaler un problème' }} />
      <RadioGroup
        title="Quel est le problème ?"
        items={REASONS.map((id) => ({ id, title: CLAIM_REASON_LABELS[id] }))}
        value={reason}
        onChange={(id) => setReason(id as ClaimReason)}
      />
      <TextField
        label="Décrivez ce qui ne va pas"
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={1000}
        placeholder="Ex. : le sac de riz est arrivé déchiré."
        hint={`${MIN_MESSAGE} caractères au moins`}
        style={{ minHeight: 110, textAlignVertical: 'top' }}
      />
      <View style={{ gap: theme.spacing.sm }}>
        <Text variant="label">Photos (facultatif, {CLAIM_MAX_PHOTOS} au plus)</Text>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          {photos.map((p, i) => (
            <View
              key={p.uri}
              style={{ flex: 1, aspectRatio: 1, borderRadius: theme.radius.lg, overflow: 'hidden', maxWidth: '33%' }}
            >
              <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Retirer la photo ${i + 1}`}
                hitSlop={8}
                onPress={() => setPhotos((all) => all.filter((x) => x.uri !== p.uri))}
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: 'rgba(0,0,0,0.55)',
                }}
              >
                <Ionicons name="close" size={16} color="#fff" />
              </Pressable>
            </View>
          ))}
          {photos.length < CLAIM_MAX_PHOTOS ? (
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Ajouter une photo"
              onPress={addPhoto}
              style={{
                flex: 1,
                aspectRatio: 1,
                maxWidth: '33%',
                borderRadius: theme.radius.lg,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: theme.colors.border,
                backgroundColor: theme.colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
                gap: theme.spacing.xs,
              }}
            >
              <Ionicons name="camera-outline" size={26} color={theme.colors.textMuted} />
              <Text variant="caption" color="textMuted">
                Ajouter
              </Text>
            </PressableScale>
          ) : null}
        </View>
      </View>
      <Button label="Envoyer la réclamation" size="lg" fullWidth disabled={!ready} loading={submit.isPending} onPress={send} />
      <Text variant="caption" color="textMuted" align="center">
        Vos photos ne sont vues que par l’équipe AfriSime. Vous serez prévenu de la réponse.
      </Text>
    </ScrollView>
  );
}
