const defaults = require('./environments.json');

const firebaseKeys = ['apiKey', 'authDomain', 'projectId', 'storageBucket', 'appId'];
const localKeys = ['apiBaseUrl', 'longRequestsBaseUrl', 'passwordResetUrl', 'androidGoogleServicesFile'];
const pickStrings = (source, keys) => Object.fromEntries(keys.filter(key => typeof source?.[key] === 'string').map(key => [key, source[key]]));
const services = {
  development: {projectNumber: '821230878075', runHash: 'dssynr3rya'},
  production: {projectNumber: '834149578442', runHash: 'r4s674hbqq'},
};

function validateConnection(config) {
  const {environment, firebase} = config;
  const expected = defaults[environment].firebase;
  const {projectNumber, runHash} = services[environment];
  const other = defaults[environment === 'development' ? 'production' : 'development'].firebase;
  if (firebase.projectId !== expected.projectId || firebase.authDomain !== expected.authDomain
    || !firebase.apiKey || firebase.apiKey === other.apiKey
    || !firebase.appId.startsWith(`1:${projectNumber}:`)
    || ![`${expected.projectId}.firebasestorage.app`, `${expected.projectId}.appspot.com`].includes(firebase.storageBucket)) {
    throw new Error(`Firebase client configuration must belong to the ${environment} project (${expected.projectId}).`);
  }
  const hostingHosts = [`${expected.projectId}.web.app`, `${expected.projectId}.firebaseapp.com`];
  if (environment === 'production') hostingHosts.push('neuroclarity.ai', 'www.neuroclarity.ai');
  for (const key of ['apiBaseUrl', 'longRequestsBaseUrl', 'passwordResetUrl']) {
    const value = config[key];
    if (!value && key !== 'apiBaseUrl') continue;
    let url;
    try { url = new URL(value); } catch { throw new Error(`Set a valid ${environment} ${key}.`); }
    if (value.trim() !== value || url.username || url.password || url.search || url.hash) throw new Error(`Invalid ${environment} ${key}.`);
    const localhost = ['localhost', '127.0.0.1', '[::1]', '10.0.2.2'].includes(url.hostname);
    if (environment === 'development' && localhost && ['http:', 'https:'].includes(url.protocol)) continue;
    const serviceName = key === 'passwordResetUrl' ? 'sendpasswordresetlink' : 'ssr';
    const functionPath = key === 'passwordResetUrl' ? '/sendPasswordResetLink' : '/ssr';
    const originOnly = url.pathname === '/' || url.pathname === '';
    const runHost = [`${serviceName}-${runHash}-uc.a.run.app`, `${serviceName}-${projectNumber}.us-central1.run.app`].includes(url.hostname);
    const functionUrl = url.hostname === `us-central1-${expected.projectId}.cloudfunctions.net` && [functionPath, `${functionPath}/`].includes(url.pathname);
    if (url.protocol !== 'https:' || url.port || !((hostingHosts.includes(url.hostname) && originOnly && key === 'apiBaseUrl') || (runHost && originOnly) || functionUrl)) {
      throw new Error(`${key} must use the ${environment} backend (${expected.projectId}); environments cannot be mixed.`);
    }
  }
}

function selectEnvironment(local = {}, env = {}) {
  const release = env.EAS_BUILD_PROFILE === 'production';
  const environment = env.NC_MOBILE_ENV || (release ? 'production' : 'development');
  if (!Object.hasOwn(defaults, environment)) throw new Error('NC_MOBILE_ENV must be development or production.');
  if (release && environment !== 'production') throw new Error('The production release profile must use production.');
  const productionBuild = environment === 'production' && (release || env.NC_MOBILE_PRODUCTION_BUILD === '1');
  if (environment === 'production' && !productionBuild) throw new Error('Use an explicit production command or the production release profile.');
  // Legacy flat local.json applies only to development. Production never inherits it.
  const overrides = local.environments?.[environment]
    || (environment === 'development' && local.environment === 'development' ? local : {});
  if (overrides.environment && overrides.environment !== environment) throw new Error('The local environment override does not match the selected environment.');
  const selected = {
    ...defaults[environment], ...pickStrings(overrides, localKeys),
    ...pickStrings(local, ['expoOwner', 'expoProjectId']),
    ...pickStrings(overrides, ['expoOwner', 'expoProjectId']),
    firebase: {...defaults[environment].firebase, ...pickStrings(overrides.firebase, firebaseKeys)},
    environment, productionBuild,
  };
  validateConnection(selected);
  return selected;
}

module.exports = {selectEnvironment};
