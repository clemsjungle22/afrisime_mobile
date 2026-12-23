import * as SecureStore from 'expo-secure-store';

/** Réglage caché du serveur : ouvert en développement, absent de la version des stores. */
type Config = typeof import('../config');

function loadConfig(dev: boolean): Config {
  const g = globalThis as unknown as { __DEV__: boolean };
  const before = g.__DEV__;
  g.__DEV__ = dev;
  let config!: Config;
  try {
    jest.isolateModules(() => {
      // Le stockage simulé est recréé dans le module isolé : on y remet le réglage du téléphone.
      const store = require('expo-secure-store') as typeof SecureStore;
      store.setItem('afrisime.server', JSON.stringify({ mode: 'demo' }));
      config = require('../config') as Config;
    });
  } finally {
    g.__DEV__ = before;
  }
  return config;
}

describe('réglage du serveur sur le téléphone', () => {
  it('développement : le mode démo enregistré est appliqué', () => {
    const config = loadConfig(true);
    expect(config.serverSettingsEnabled).toBe(true);
    expect(config.apiConfig.mock).toBe(true);
  });

  it('version des stores : réglage fermé, et un ancien mode démo est ignoré', () => {
    const config = loadConfig(false);
    expect(config.serverSettingsEnabled).toBe(false);
    expect(config.serverOverride).toBeNull();
  });
});
