const fs = require('node:fs');
const path = require('node:path');
const {androidPushRegistration, firebaseStorageBucket} = require('./config/nativePush.cjs');
const {selectEnvironment} = require('./config/environments.cjs');
const {version} = require('./package.json');
const {buildNumber} = require('./config/build.json');

module.exports = ({ config }) => {
  const filename = path.join(__dirname, 'config/local.json');
  const overrides = fs.existsSync(filename) ? JSON.parse(fs.readFileSync(filename, 'utf8')) : {};
  const local = selectEnvironment(overrides, process.env);
  const firebase = Object.fromEntries(['apiKey', 'authDomain', 'projectId', 'appId'].map(key => [key, typeof local.firebase?.[key] === 'string' ? local.firebase[key] : '']));
  const expoProjectId = typeof local.expoProjectId === 'string' && /^[a-f0-9-]{36}$/i.test(local.expoProjectId) ? local.expoProjectId : '';
  const androidGoogleServicesFile = typeof local.androidGoogleServicesFile === 'string' ? local.androidGoogleServicesFile : '';
  const pushAndroidConfigured = androidPushRegistration(__dirname, androidGoogleServicesFile, firebase.projectId);
  const storageBucket = firebaseStorageBucket(__dirname, androidGoogleServicesFile, firebase.projectId, local.firebase?.storageBucket);
  if (storageBucket) firebase.storageBucket = storageBucket;
  return { ...config, ...(typeof local.expoOwner === 'string' && local.expoOwner ? {owner: local.expoOwner} : {}), name: 'NeuroClarity', slug: 'neuroclarity-mobile', version, scheme: 'neuroclarity', orientation: 'portrait', userInterfaceStyle: 'light',
    icon: './assets/brand-icon.png',
    ios: { buildNumber: String(buildNumber), infoPlist: {NSPhotoLibraryAddUsageDescription: 'Allow NeuroClarity to save the photo or video you selected to Photos.'}, supportsTablet: true, bundleIdentifier: 'com.neuroclarity.doctors', config: { usesNonExemptEncryption: false } },
    android: { versionCode: buildNumber, blockedPermissions: ['android.permission.READ_EXTERNAL_STORAGE', 'android.permission.READ_MEDIA_IMAGES', 'android.permission.READ_MEDIA_VIDEO', 'android.permission.READ_MEDIA_AUDIO', 'android.permission.READ_MEDIA_VISUAL_USER_SELECTED', 'android.permission.ACCESS_MEDIA_LOCATION'], softwareKeyboardLayoutMode: 'resize', package: 'com.neuroclarity.doctors', ...(androidGoogleServicesFile ? {googleServicesFile: androidGoogleServicesFile} : {}), adaptiveIcon: { foregroundImage: './assets/brand-icon.png', backgroundColor: '#F7F8F5' } },
    web: { favicon: './assets/brand-icon.png', name: 'NeuroClarity' },
    plugins: ['./config/withMediaSaving.cjs', 'expo-secure-store', 'expo-asset', ['expo-video', {supportsBackgroundPlayback: false, supportsPictureInPicture: false}], ['expo-image-picker', {cameraPermission: 'Allow NeuroClarity to photograph documents to attach to a patient.', photosPermission: 'Allow NeuroClarity to select clinical photos and videos to attach to a patient.', microphonePermission: false}], ['expo-notifications', {defaultChannel: 'patient-status'}], ['expo-media-library', {photosPermission: false, savePhotosPermission: 'Allow NeuroClarity to save the photo or video you selected to Photos.', granularPermissions: [], isAccessMediaLocationEnabled: false}]],
    extra: { eas: {projectId: expoProjectId || undefined}, mobile: { expoProjectId, pushAndroidConfigured, environment: local.environment,
      longRequestsBaseUrl: typeof local.longRequestsBaseUrl === 'string' ? local.longRequestsBaseUrl : '',
      apiBaseUrl: typeof local.apiBaseUrl === 'string' ? local.apiBaseUrl : '',
      passwordResetUrl: typeof local.passwordResetUrl === 'string' ? local.passwordResetUrl : '', firebase,
      productionBuild: local.productionBuild } },
  };
};
