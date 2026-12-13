import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Complète app.json pour les builds EAS : google-services.json n'est pas dans git, il est fourni
 * par la variable d'environnement EAS de type fichier GOOGLE_SERVICES_JSON (en local : le fichier).
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? config.android?.googleServicesFile,
  },
});
