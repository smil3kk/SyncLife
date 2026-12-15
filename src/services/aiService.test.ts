import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearGeminiApiKey,
  extractExactGeminiApiErrorMessage,
  GEMINI_API_KEY_STORAGE_KEY,
  GEMINI_MODEL,
  getRequiredGeminiApiKey,
  getStoredGeminiApiKey,
  hasStoredGeminiApiKey,
  isMissingApiKeyError,
  maskGeminiApiKey,
  MissingApiKeyError,
  saveGeminiApiKey,
  validateGeminiApiKey,
} from './aiService';

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return { store, mockStorage };
}

test('GEMINI_MODEL is strictly pinned to gemini-4-hydrogen', () => {
  assert.equal(GEMINI_MODEL, 'gemini-4-hydrogen');
});

test('validateGeminiApiKey trims and accepts valid AQ. and AIza keys', () => {
  const validAIza = validateGeminiApiKey(
    '  AIzaSyD-ExampleValidKey1234567890abcd  '
  );
  assert.equal(validAIza.valid, true);
  if (validAIza.valid) {
    assert.equal(validAIza.key, 'AIzaSyD-ExampleValidKey1234567890abcd');
  }

  const validAQ = validateGeminiApiKey(
    '\nAQ.Ab8RN6ExampleValidKey1234567890xyz\t'
  );
  assert.equal(validAQ.valid, true);
  if (validAQ.valid) {
    assert.equal(validAQ.key, 'AQ.Ab8RN6ExampleValidKey1234567890xyz');
  }
});

test('validateGeminiApiKey rejects empty, wrong prefix, internal spaces, and short keys with Polish messages', () => {
  const empty = validateGeminiApiKey('   ');
  assert.equal(empty.valid, false);

  const wrongPrefix = validateGeminiApiKey('sk-proj-1234567890123456789012345');
  assert.equal(wrongPrefix.valid, false);
  if (!wrongPrefix.valid) {
    assert.match(wrongPrefix.error, /AQ\..*AIza/);
  }

  const withSpace = validateGeminiApiKey('AIzaSyExample WithSpaces1234567890');
  assert.equal(withSpace.valid, false);
  if (!withSpace.valid) {
    assert.match(withSpace.error, /spacji/i);
  }

  const tooShort = validateGeminiApiKey('AIza123456');
  assert.equal(tooShort.valid, false);
  if (!tooShort.valid) {
    assert.match(tooShort.error, /za krótki/i);
  }
});

test('strict BYOK reads/writes exclusively localStorage and never falls back to env vars', () => {
  const { store } = installMockLocalStorage();
  const prevGeminiEnv = process.env.GEMINI_API_KEY;
  const prevViteEnv = process.env.VITE_GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'AIzaSyEnvVarShouldNeverBeUsed1234567890';
  process.env.VITE_GEMINI_API_KEY = 'AIzaSyViteEnvShouldNeverBeUsed1234567890';

  try {
    assert.equal(getStoredGeminiApiKey(), null);
    assert.equal(hasStoredGeminiApiKey(), false);

    assert.throws(
      () => getRequiredGeminiApiKey(),
      (err: unknown) => {
        assert.ok(err instanceof MissingApiKeyError);
        assert.equal(isMissingApiKeyError(err), true);
        return true;
      }
    );

    const saved = saveGeminiApiKey('  AQ.TestUserKey1234567890abcdef  ');
    assert.equal(saved.valid, true);
    assert.equal(
      store.get(GEMINI_API_KEY_STORAGE_KEY),
      'AQ.TestUserKey1234567890abcdef'
    );
    assert.equal(getStoredGeminiApiKey(), 'AQ.TestUserKey1234567890abcdef');
    assert.equal(hasStoredGeminiApiKey(), true);
    assert.equal(getRequiredGeminiApiKey(), 'AQ.TestUserKey1234567890abcdef');
    assert.equal(
      maskGeminiApiKey('AQ.TestUserKey1234567890abcdef'),
      'AQ.Tes••••••••cdef'
    );

    clearGeminiApiKey();
    assert.equal(getStoredGeminiApiKey(), null);
    assert.equal(hasStoredGeminiApiKey(), false);
  } finally {
    if (prevGeminiEnv === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevGeminiEnv;
    if (prevViteEnv === undefined) delete process.env.VITE_GEMINI_API_KEY;
    else process.env.VITE_GEMINI_API_KEY = prevViteEnv;
  }
});

test('extractExactGeminiApiErrorMessage preserves exact Google API error details', () => {
  const jsonWrapped = new Error(
    JSON.stringify({
      error: {
        code: 400,
        message: 'API key not valid. Please pass a valid API key.',
        status: 'INVALID_ARGUMENT',
      },
    })
  );
  assert.equal(
    extractExactGeminiApiErrorMessage(jsonWrapped),
    '400 (INVALID_ARGUMENT) API key not valid. Please pass a valid API key.'
  );

  const nestedObj = {
    error: { message: 'Model gemini-4-hydrogen is not found for API version v1beta.' },
  };
  assert.equal(
    extractExactGeminiApiErrorMessage(nestedObj),
    'Model gemini-4-hydrogen is not found for API version v1beta.'
  );

  assert.equal(
    extractExactGeminiApiErrorMessage(new Error('403 Forbidden: quota exceeded')),
    '403 Forbidden: quota exceeded'
  );
});
