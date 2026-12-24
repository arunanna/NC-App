export function validatePasswordChange({oldPassword, newPassword, confirmPassword}) {
  if (typeof oldPassword !== 'string' || !oldPassword || typeof newPassword !== 'string' || !newPassword || typeof confirmPassword !== 'string' || !confirmPassword) throw new Error('Enter all three password fields.');
  if (newPassword.length < 8) throw new Error('New password must be at least 8 characters.');
  if (newPassword !== confirmPassword) throw new Error('New password and confirmation do not match.');
  if (newPassword === oldPassword) throw new Error('Choose a new password different from your old password.');
  // Passwords are never trimmed, logged, or placed in app persistence.
  return {oldPassword, newPassword};
}

export function passwordChangeMessage(error) {
  if (['auth/wrong-password', 'auth/invalid-credential'].includes(error?.code)) return 'Old password is incorrect.';
  if (['auth/weak-password', 'auth/password-does-not-meet-requirements'].includes(error?.code)) return 'Choose a stronger new password that meets your account security requirements.';
  if (['auth/requires-recent-login', 'auth/user-token-expired', 'auth/invalid-user-token'].includes(error?.code)) return 'Please sign in again before updating your password.';
  if (error?.code === 'auth/too-many-requests') return 'Too many attempts. Please wait before trying again.';
  if (error?.code === 'auth/operation-not-allowed') return 'Password updates are unavailable for this sign-in method.';
  if (error?.code === 'auth/network-request-failed') return 'Check your connection and try again.';
  return 'Your password could not be updated. Please try again.';
}
