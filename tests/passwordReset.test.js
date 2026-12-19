import test from 'node:test';
import assert from 'node:assert/strict';
import {sendPasswordReset} from '../src/services/passwordReset.js';
const run = (status, data = {}) => sendPasswordReset({url: 'https://example.invalid/reset', email: 'doctor@example.invalid',
  fetchImpl: async () => ({ok: status === 200, status, json: async () => data})});
test('reset requests trim email and send the existing public POST contract', async () => {
  await sendPasswordReset({url: 'https://example.invalid/reset', email: ' doctor@example.invalid ',
    fetchImpl: async (url, options) => {
      assert.equal(url, 'https://example.invalid/reset'); assert.equal(options.method, 'POST');
      assert.equal(options.redirect, 'error'); assert.deepEqual(JSON.parse(options.body), {email: 'doctor@example.invalid'});
      return {ok: true};
    }});
});
test('reset distinguishes missing accounts, throttling and provider errors', async () => {
  await assert.rejects(run(404, {code: 'account-not-found'}), /No account is associated/);
  await assert.rejects(run(429), /Too many password reset requests/);
  await assert.rejects(run(500, {error: 'private provider details'}), /^Error: The reset request could not be sent/);
  await assert.rejects(run(404), /^Error: The reset request could not be sent/);
});
test('reset handles network errors and non-JSON provider responses', async () => {
  await assert.rejects(sendPasswordReset({url: '', email: 'doctor@example.invalid', fetchImpl: async () => {throw new Error('offline');}}), /Check your connection/);
  await assert.rejects(sendPasswordReset({url: '', email: 'doctor@example.invalid', fetchImpl: async () => ({ok: false, status: 500, json: async () => {throw new Error('invalid json');}})}), /could not be sent/);
});
