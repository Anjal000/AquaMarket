const { existsSync } = require('node:fs');
const { join } = require('node:path');

module.exports = ({ config }) => ({
  ...config,
  plugins: [...(config.plugins ?? []), 'expo-notifications'],
  android: {
    ...config.android,
    ...(existsSync(join(__dirname, 'google-services.json')) && {
      googleServicesFile: './google-services.json',
    }),
  },
});
