import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/** Côté le plus long d'une photo envoyée : assez pour lire une pièce d'identité ou voir un dégât. */
const MAX_SIDE = 1600;

/**
 * Réduit une photo avant l'envoi (JPEG ~300 à 600 Ko au lieu de 3 à 5 Mo) : envoi rapide en 3G,
 * et sous la limite de taille d'une requête de l'hébergeur (4,5 Mo sur Vercel, toutes photos comprises).
 * En cas d'échec, la photo d'origine est envoyée telle quelle.
 */
export async function shrinkPhoto(uri: string): Promise<string> {
  try {
    const image = await ImageManipulator.manipulate(uri, { maxWidth: MAX_SIDE, maxHeight: MAX_SIDE }).renderAsync();
    const saved = await image.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
    return saved.uri;
  } catch {
    return uri;
  }
}
