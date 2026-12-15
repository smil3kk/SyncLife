import test from 'node:test';
import assert from 'node:assert/strict';
import { mapGoogleAuthError } from './authErrorMapper';

test('mapGoogleAuthError maps required popup and network error codes to clear Polish messages', () => {
  const closed = mapGoogleAuthError({ code: 'auth/popup-closed-by-user' });
  assert.match(closed, /zamknięte/i);

  const blocked = mapGoogleAuthError({ code: 'auth/popup-blocked' });
  assert.match(blocked, /zablokowała/i);
  assert.match(blocked, /Safari/i);

  const cancelled = mapGoogleAuthError({
    code: 'auth/cancelled-popup-request',
  });
  assert.match(cancelled, /przerwana/i);

  const network = mapGoogleAuthError({ code: 'auth/network-request-failed' });
  assert.match(network, /siecią|internet/i);

  const domain = mapGoogleAuthError({ code: 'auth/unauthorized-domain' });
  assert.match(domain, /autoryzowanych domen/i);

  const fallback = mapGoogleAuthError(null);
  assert.match(fallback, /Nie udało się zalogować/i);
});
