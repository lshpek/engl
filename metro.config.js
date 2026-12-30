const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Force all packages (including react-native-body-highlighter) to use the
// single Expo-compatible root react-native-svg instead of stale nested copies.
const rootOrigin = path.join(__dirname, 'App.tsx');
const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'react-native-svg' || moduleName.startsWith('react-native-svg/')) {
    const nextContext = { ...context, originModulePath: rootOrigin };
    if (originalResolveRequest) {
      return originalResolveRequest(nextContext, moduleName, platform);
    }
    return context.resolveRequest(nextContext, moduleName, platform);
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
