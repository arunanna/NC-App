export const EMPTY_CONFIG = {
  environment: 'demo',
  apiBaseUrl: '',
  passwordResetUrl: '',
  firebase: { apiKey: '', authDomain: '', projectId: '', appId: '' },
};

export function isSafeUrl(value, environment = 'development') {
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:') return true;
    return environment === 'development' && url.protocol === 'http:'
      && ['localhost', '127.0.0.1', '[::1]', '10.0.2.2'].includes(url.hostname);
  } catch { return false; }
}

export function resolveConfig(input = {}, bundleEnvironment) {
  const environment = input.environment || 'demo';
  const config = { ...EMPTY_CONFIG, environment, apiBaseUrl: String(input.apiBaseUrl || '').replace(/\/+$/, ''),
    longRequestsBaseUrl: String(input.longRequestsBaseUrl || '').replace(/\/+$/, ''),
    expoProjectId: typeof input.expoProjectId === 'string' && /^[a-f0-9-]{36}$/i.test(input.expoProjectId) ? input.expoProjectId : '',
    pushAndroidConfigured: input.pushAndroidConfigured === true,
    passwordResetUrl: String(input.passwordResetUrl || ''), firebase: { ...EMPTY_CONFIG.firebase, ...input.firebase } };
  if (bundleEnvironment && environment !== bundleEnvironment) return { ...config, connected: false, error: `Rebuild the app for ${bundleEnvironment}; the installed native configuration uses ${environment}.` };
  if (environment === 'demo') return { ...config, connected: false, error: null };
  if (!['development', 'production'].includes(environment)) return { ...config, connected: false, error: 'Use the development or explicit production run command.' };
  if (environment === 'production' && input.productionBuild !== true) return { ...config, connected: false, error: 'Production requires an explicit production build or run command.' };
  if (!isSafeUrl(config.apiBaseUrl, environment)) return { ...config, connected: false, error: `Set a valid ${environment} API URL in config/local.json.` };
  if (Object.keys(EMPTY_CONFIG.firebase).some(key => typeof config.firebase[key] !== 'string' || !config.firebase[key].trim())) return { ...config, connected: false, error: 'Complete the public Firebase configuration in config/local.json.' };
  if (config.firebase.storageBucket && !/^[a-z0-9][a-z0-9._-]{1,221}[a-z0-9]$/.test(config.firebase.storageBucket)) return {...config, connected: false, error: 'Set a valid public Firebase Storage bucket name.'};
  if (config.longRequestsBaseUrl && !isSafeUrl(config.longRequestsBaseUrl, environment)) return {...config, connected: false, error: 'Set a valid HTTPS document-reading service URL.'};
  if (config.passwordResetUrl && !isSafeUrl(config.passwordResetUrl, environment)) return { ...config, connected: false, error: 'The password-reset function URL must use HTTPS.' };
  return { ...config, connected: true, error: null };
}
