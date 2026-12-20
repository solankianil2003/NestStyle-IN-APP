const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

/**
 * Hardens AndroidManifest.xml (allowBackup=false, usesCleartextTraffic=false)
 * and restricts Gradle native architectures to arm64-v8a & armeabi-v7a
 * so release APKs drop unused x86/x86_64 binaries on Expo SDK 52.
 */
module.exports = function withAndroidSecurity(config) {
  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    if (application) {
      application.$ = application.$ || {};
      application.$['android:allowBackup'] = 'false';
      application.$['android:usesCleartextTraffic'] = 'false';
    }
    return modConfig;
  });

  config = withGradleProperties(config, (modConfig) => {
    const props = modConfig.modResults.filter(
      (item) => !(item.type === 'property' && item.key === 'reactNativeArchitectures')
    );
    props.push({
      type: 'property',
      key: 'reactNativeArchitectures',
      value: 'arm64-v8a,armeabi-v7a',
    });
    modConfig.modResults = props;
    return modConfig;
  });

  return config;
};
