const fs = require('node:fs');
const path = require('node:path');
function androidPushRegistration(root, filename, projectId, packageName = 'com.neuroclarity.doctors') {
  if (!filename) return false;
  if (!/^\.\/config\/[A-Za-z0-9_.-]+\.json$/.test(filename) || filename.includes('..')) throw new Error('Use a public Android registration JSON under config/.');
  const registration = JSON.parse(fs.readFileSync(path.join(root, filename), 'utf8'));
  if (registration.project_info?.project_id !== projectId || !registration.client?.some(client => client.client_info?.android_client_info?.package_name === packageName)) throw new Error('Android push registration must match this Firebase project and package.');
  return true;
}
module.exports = {androidPushRegistration};
