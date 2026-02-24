// babel.config.js
// Required by Expo's metro bundler.
// expo-router also needs babel-preset-expo for file-based routing to work.
module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
  };
};
