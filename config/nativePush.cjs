const fs = require('node:fs');
const path = require('node:path');
function readAndroidRegistration(root, filename, projectId, packageName = 'com.neuroclarity.doctors') {
  if (!filename) return null;
  if (!/^\.\/config\/[A-Za-z0-9_.-]+\.json$/.test(filename) || filename.includes('..')) throw new Error('Use a public Android registration JSON under config/.');
  const registration = JSON.parse(fs.readFileSync(path.join(root, filename), 'utf8'));
  if (registration.project_info?.project_id !== projectId || !registration.client?.some(client => client.client_info?.android_client_info?.package_name === packageName)) throw new Error('Android push registration must match this Firebase project and package.');
  return registration;
}
function androidPushRegistration(root, filename, projectId, packageName) {
  return !!readAndroidRegistration(root, filename, projectId, packageName);
}
function firebaseStorageBucket(root, filename, projectId, configuredBucket = '') {
  const bucket = configuredBucket || readAndroidRegistration(root, filename, projectId)?.project_info?.storage_bucket || '';
  if (typeof bucket !== 'string' || (bucket && !/^[a-z0-9][a-z0-9._-]{1,221}[a-z0-9]$/.test(bucket))) throw new Error('Set a public Firebase Storage bucket name, without a URL scheme.');
  return bucket;
}
module.exports = {androidPushRegistration, firebaseStorageBucket};
