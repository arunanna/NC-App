// Map only the shared backend's public reset outcomes, never arbitrary text.
export async function sendPasswordReset({url, email, fetchImpl = fetch}) {
  let response;
  try {
    response = await fetchImpl(url, {method: 'POST', redirect: 'error',
      headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: email.trim()})});
  } catch { throw new Error('Unable to send the request. Check your connection and try again.'); }
  if (response.ok) return;
  const data = await response.json().catch(() => ({}));
  if (response.status === 404 && data?.code === 'account-not-found') {
    throw new Error('No account is associated with this email address. Check the address or contact NeuroClarity.');
  }
  if (response.status === 429) throw new Error('Too many password reset requests. Please try again later.');
  throw new Error('The reset request could not be sent. Please try again.');
}
