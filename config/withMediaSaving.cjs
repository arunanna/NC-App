const {withAndroidManifest, AndroidConfig} = require('expo/config-plugins');

// Saving an app-owned file uses MediaStore on Android 10+. Keep scoped storage
// enabled. Register this plugin first so its manifest action runs last.
// Photo selection continues to use the operating system's picker.
module.exports = config => withAndroidManifest(config, result => {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
  delete application.$['android:requestLegacyExternalStorage'];
  return result;
});
