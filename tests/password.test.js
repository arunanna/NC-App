import test from 'node:test';
import assert from 'node:assert/strict';
import {passwordChangeMessage, validatePasswordChange} from '../src/domain/password.js';

test('password changes require old, new and matching confirmation without trimming secrets', () => {
  const values = {oldPassword: ' synthetic-old ', newPassword: ' synthetic-new ', confirmPassword: ' synthetic-new '};
  assert.deepEqual(validatePasswordChange(values), {oldPassword: values.oldPassword, newPassword: values.newPassword});
  assert.throws(() => validatePasswordChange({...values, oldPassword: ''}), /all three/);
  assert.throws(() => validatePasswordChange({...values, newPassword: 'short', confirmPassword: 'short'}), /at least 8/);
  assert.throws(() => validatePasswordChange({...values, confirmPassword: 'different'}), /do not match/);
  assert.throws(() => validatePasswordChange({...values, newPassword: values.oldPassword, confirmPassword: values.oldPassword}), /different from/);
});

test('password errors identify old-password, policy, throttle and recent-login failures without SDK details', () => {
  assert.equal(passwordChangeMessage({code: 'auth/wrong-password'}), 'Old password is incorrect.');
  assert.match(passwordChangeMessage({code: 'auth/password-does-not-meet-requirements'}), /stronger/);
  assert.match(passwordChangeMessage({code: 'auth/requires-recent-login'}), /sign in again/);
  assert.match(passwordChangeMessage({code: 'auth/too-many-requests'}), /Too many attempts/);
  assert.doesNotMatch(passwordChangeMessage({message: 'internal private detail'}), /internal private detail/);
});
