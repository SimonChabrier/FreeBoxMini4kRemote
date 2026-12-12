const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  // La version PC (Electron) ne fait pas partie du bundle mobile.
  resolver: { blockList: [/[\\/]desktop[\\/].*/] },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
