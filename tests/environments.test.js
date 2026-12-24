import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
const {selectEnvironment} = require('../config/environments.cjs');
const defaults = require('../config/environments.json');
const production = {NC_MOBILE_ENV: 'production', NC_MOBILE_PRODUCTION_BUILD: '1'};

test('local runs and production-mode bundle exports default to the website development project', () => {
  for (const env of [{}, {NODE_ENV: 'production'}, {NC_MOBILE_PRODUCTION_BUILD: '1'}]) {
    const config = selectEnvironment({}, env);
    assert.equal(config.environment, 'development');
    assert.equal(config.productionBuild, false);
    assert.equal(config.firebase.projectId, 'nc-web-dev');
    assert.equal(config.apiBaseUrl, 'https://nc-web-dev.web.app');
  }
});

test('production is explicit and releases cannot select development', () => {
  assert.throws(() => selectEnvironment({}, {NC_MOBILE_ENV: 'production'}), /explicit production/);
  assert.throws(() => selectEnvironment({}, {NC_MOBILE_ENV: 'prod'}), /development or production/);
  assert.throws(() => selectEnvironment({}, {NC_MOBILE_ENV: 'toString'}), /development or production/);
  assert.throws(() => selectEnvironment({}, {EAS_BUILD_PROFILE: 'production', NC_MOBILE_ENV: 'development'}), /release profile/);
  for (const env of [production, {EAS_BUILD_PROFILE: 'production'}]) {
    const config = selectEnvironment({}, env);
    assert.equal(config.environment, 'production');
    assert.equal(config.productionBuild, true);
    assert.equal(config.firebase.projectId, 'neuroclarity-web');
    assert.equal(config.apiBaseUrl, 'https://neuroclarity.ai');
  }
});

test('legacy development overrides are retained locally and never copied into production', () => {
  const local = {environment: 'development', ...defaults.development, apiBaseUrl: 'http://localhost:3000', androidGoogleServicesFile: './config/google-services.json', expoOwner: 'public-owner'};
  assert.equal(selectEnvironment(local).apiBaseUrl, 'http://localhost:3000');
  const config = selectEnvironment(local, production);
  assert.equal(config.apiBaseUrl, defaults.production.apiBaseUrl);
  assert.equal(config.androidGoogleServicesFile, undefined);
  assert.equal(config.expoOwner, 'public-owner');
  assert.equal(selectEnvironment({environment: 'production', ...defaults.production}).environment, 'development');
});

test('per-environment overrides select only the intended public configuration', () => {
  const local = {serverSecret: 'synthetic-do-not-publish', firebase: {privateKey: 'synthetic-do-not-publish'}, environments: {
    development: {apiBaseUrl: 'http://10.0.2.2:3000', androidGoogleServicesFile: './config/google-services.dev.json', serverSecret: 'synthetic-do-not-publish'},
    production: {androidGoogleServicesFile: './config/google-services.prod.json', firebase: {privateKey: 'synthetic-do-not-publish'}},
  }};
  assert.equal(selectEnvironment(local).apiBaseUrl, 'http://10.0.2.2:3000');
  assert.equal(selectEnvironment(local).androidGoogleServicesFile, './config/google-services.dev.json');
  const config = selectEnvironment(local, production);
  assert.equal(config.androidGoogleServicesFile, './config/google-services.prod.json');
  assert.equal(JSON.stringify(config).includes('synthetic-do-not-publish'), false);
});

test('mixed Firebase projects, credentials, app registrations and buckets fail before launch', () => {
  for (const environment of ['development', 'production']) {
    const env = environment === 'production' ? production : {};
    const other = defaults[environment === 'development' ? 'production' : 'development'];
    for (const key of ['projectId', 'authDomain', 'apiKey', 'appId', 'storageBucket']) {
      assert.throws(() => selectEnvironment({environments: {[environment]: {firebase: {[key]: other.firebase[key]}}}}, env), /must belong/);
    }
  }
});

test('every service URL stays in its selected environment, including reset and long requests', () => {
  for (const environment of ['development', 'production']) {
    const env = environment === 'production' ? production : {};
    const other = defaults[environment === 'development' ? 'production' : 'development'];
    for (const key of ['apiBaseUrl', 'longRequestsBaseUrl', 'passwordResetUrl']) {
      for (const value of [other[key], 'https://untrusted.invalid', `${defaults[environment][key]}?redirect=other`]) {
        assert.throws(() => selectEnvironment({environments: {[environment]: {[key]: value}}}, env), /environments cannot be mixed|Invalid/);
      }
    }
  }
  assert.throws(() => selectEnvironment({environments: {production: {apiBaseUrl: 'http://localhost:3000'}}}, production), /environments cannot be mixed/);
  assert.throws(() => selectEnvironment({environments: {development: {apiBaseUrl: 'https://user:pass@nc-web-dev.web.app'}}}), /Invalid/);
});

test('store release profiles use production and exclude the synthetic harness', () => {
  const {build} = require('../eas.json');
  assert.equal(build.production.distribution, 'store');
  assert.equal(build.production.environment, 'production');
  assert.equal(build.production.env.EXPO_PUBLIC_E2E, '0');
  assert.equal(build.production.env.EXPO_NO_DOTENV, '1');
  assert.equal(selectEnvironment({}, build.production.env).environment, 'production');
  assert.equal(selectEnvironment({}, build.development.env).environment, 'development');
});
