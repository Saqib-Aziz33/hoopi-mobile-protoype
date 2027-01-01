const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function load(file, dependencies = {}) {
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, '../src', file + '.ts'), 'utf8'),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const result = {};
  new Function('require', 'exports', 'module', code)(
    (id) => (Object.hasOwn(dependencies, id) ? dependencies[id] : require(id)),
    result,
    { exports: result },
  );
  return result;
}

function createSecureStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    module: {
      getItemAsync: async (key) => (map.has(key) ? map.get(key) : null),
      setItemAsync: async (key, value) => {
        map.set(key, value);
      },
      deleteItemAsync: async (key) => {
        map.delete(key);
      },
    },
  };
}

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function installFetch(handler) {
  const original = global.fetch;
  const requests = [];
  global.fetch = async (url, init = {}) => {
    const request = {
      url: String(url),
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
    };
    requests.push(request);
    return handler(request, requests.length);
  };
  return {
    requests,
    restore() {
      global.fetch = original;
    },
  };
}

function loadApi(secure) {
  return load('lib/api', {
    'expo-secure-store': secure.module,
    './event-stream': {
      EventStreamDecoder: class EventStreamDecoder {
        push() {}
      },
    },
  });
}

function loadGoogleSignIn(options = {}) {
  const configureCalls = [];
  let signOutCalls = 0;
  let hasPlayServicesCalls = 0;
  const platform = { OS: options.platform ?? 'android' };
  const extra = options.extra ?? {
    googleWebClientId: 'test-web-client-id',
    googleIosClientId: 'test-ios-client-id',
  };
  const signInResult = options.signInResult ?? {
    type: 'success',
    data: { idToken: 'google-id-token' },
  };
  const mod = load('lib/google-signin', {
    'react-native': {
      Platform: platform,
      TurboModuleRegistry: {
        get: (name) =>
          options.nativeModulePresent === false
            ? null
            : name === 'RNGoogleSignin'
              ? {}
              : null,
      },
    },
    'expo-constants': {
      __esModule: true,
      AppOwnership: { Expo: 'expo' },
      default: {
        appOwnership: options.expoGo ? 'expo' : 'standalone',
        expoConfig: { extra },
      },
    },
    '@react-native-google-signin/google-signin': {
      GoogleSignin: {
        configure: (config) => configureCalls.push(config),
        signIn: async () =>
          typeof signInResult === 'function' ? signInResult() : signInResult,
        signOut: async () => {
          signOutCalls += 1;
          return null;
        },
        hasPlayServices: async () => {
          hasPlayServicesCalls += 1;
          return true;
        },
      },
      isCancelledResponse: (response) => response.type === 'cancelled',
      isSuccessResponse: (response) => response.type === 'success',
      isErrorWithCode: (error) =>
        Boolean(error && typeof error === 'object' && 'code' in error),
      statusCodes: {
        SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
        IN_PROGRESS: 'IN_PROGRESS',
        PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
      },
    },
  });
  return {
    mod,
    configureCalls,
    get signOutCalls() {
      return signOutCalls;
    },
    get hasPlayServicesCalls() {
      return hasPlayServicesCalls;
    },
    platform,
  };
}

const profile = {
  id: 7,
  email: 'person@example.com',
  full_name: 'Person',
  is_active: true,
  is_superuser: false,
};

test('successful Google sign-in stores tokens and loads profile', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  const google = loadGoogleSignIn();
  const flow = load('lib/google-auth-flow', {
    './api': api,
    './google-signin': google.mod,
  });
  const fetchMock = installFetch((request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname === '/api/v1/auth/google/mobile') {
      assert.equal(request.method, 'POST');
      assert.deepEqual(request.body, { id_token: 'google-id-token' });
      assert.equal(request.headers.get('Authorization'), null);
      return jsonResponse({
        access_token: 'access-1',
        refresh_token: 'refresh-1',
        token_type: 'bearer',
        expires_in: 900,
      });
    }
    if (pathname === '/api/v1/auth/profile') {
      assert.equal(request.headers.get('Authorization'), 'Bearer access-1');
      return jsonResponse(profile);
    }
    throw new Error(`Unexpected request: ${request.url}`);
  });
  try {
    const before = Date.now();
    const user = await flow.signInWithGoogle();
    assert.deepEqual(user, profile);
    assert.equal(google.configureCalls.length, 1);
    assert.deepEqual(google.configureCalls[0], {
      webClientId: 'test-web-client-id',
      iosClientId: 'test-ios-client-id',
    });
    assert.equal(google.hasPlayServicesCalls, 1);
    assert.equal(secure.map.get('hoopi_access_token'), 'access-1');
    assert.equal(secure.map.get('hoopi_refresh_token'), 'refresh-1');
    const expiresAt = Number(secure.map.get('hoopi_access_token_expiry'));
    assert.ok(expiresAt >= before + 900_000);
    assert.ok(expiresAt <= Date.now() + 900_000);
    assert.equal(fetchMock.requests.length, 2);
  } finally {
    fetchMock.restore();
  }
});

test('missing Google ID token shows an error and does not call the backend', async () => {
  const google = loadGoogleSignIn({
    signInResult: { type: 'success', data: { idToken: null } },
  });
  const backendCalls = [];
  const api = {
    authApi: {
      signInWithGoogle: async (token) => {
        backendCalls.push(token);
        return profile;
      },
    },
  };
  const flow = load('lib/google-auth-flow', {
    './api': api,
    './google-signin': google.mod,
  });
  await assert.rejects(
    () => flow.signInWithGoogle(),
    /did not return an ID token/i,
  );
  assert.equal(backendCalls.length, 0);
});

test('refresh on 401 rotates and saves the new refresh token', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  await api.tokenStore.save({
    access_token: 'old-access',
    refresh_token: 'old-refresh',
    expires_in: 900,
  });
  let refreshCalls = 0;
  const fetchMock = installFetch((request) => {
    if (request.url.endsWith('/auth/profile')) {
      if (request.headers.get('Authorization') === 'Bearer new-access') {
        return jsonResponse(profile);
      }
      return jsonResponse({ detail: 'expired' }, 401);
    }
    if (request.url.endsWith('/auth/mobile/refresh')) {
      refreshCalls += 1;
      assert.equal(request.method, 'POST');
      assert.deepEqual(request.body, { refresh_token: 'old-refresh' });
      assert.equal(request.headers.get('Authorization'), null);
      return jsonResponse({
        access_token: 'new-access',
        refresh_token: 'new-refresh',
        token_type: 'bearer',
        expires_in: 900,
      });
    }
    throw new Error(`Unexpected request: ${request.url}`);
  });
  try {
    const before = Date.now();
    const user = await api.authApi.profile();
    assert.deepEqual(user, profile);
    assert.equal(refreshCalls, 1);
    assert.equal(await api.tokenStore.getAccessToken(), 'new-access');
    assert.equal(await api.tokenStore.getRefreshToken(), 'new-refresh');
    const expiresAt = await api.tokenStore.getExpiresAt();
    assert.ok(expiresAt >= before + 900_000);
    await api.authApi.profile();
  } finally {
    fetchMock.restore();
  }
});

test('concurrent 401s share one refresh request and never resend the old refresh token', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  await api.tokenStore.save({
    access_token: 'old-access',
    refresh_token: 'old-refresh',
    expires_in: 900,
  });
  const refreshTokens = [];
  const fetchMock = installFetch((request) => {
    if (request.url.endsWith('/auth/mobile/refresh')) {
      refreshTokens.push(request.body.refresh_token);
      return new Promise((resolve) => {
        setTimeout(
          () =>
            resolve(
              jsonResponse({
                access_token: 'new-access',
                refresh_token: 'new-refresh',
                token_type: 'bearer',
                expires_in: 900,
              }),
            ),
          10,
        );
      });
    }
    if (request.url.endsWith('/auth/profile')) {
      return request.headers.get('Authorization') === 'Bearer new-access'
        ? jsonResponse(profile)
        : jsonResponse({ detail: 'expired' }, 401);
    }
    throw new Error(`Unexpected request: ${request.url}`);
  });
  try {
    const [first, second] = await Promise.all([
      api.authApi.profile(),
      api.authApi.profile(),
    ]);
    assert.deepEqual(first, profile);
    assert.deepEqual(second, profile);
    assert.deepEqual(refreshTokens, ['old-refresh']);
    assert.equal(await api.tokenStore.getRefreshToken(), 'new-refresh');
  } finally {
    fetchMock.restore();
  }
});

test('failed refresh clears tokens and signs the user out', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  await api.tokenStore.save({
    access_token: 'old-access',
    refresh_token: 'old-refresh',
    expires_in: 900,
  });
  await api.setWorkspace(42);
  let signedOut = 0;
  api.setSessionExpiredHandler(() => {
    signedOut += 1;
  });
  const fetchMock = installFetch((request) => {
    if (request.url.endsWith('/auth/profile')) {
      return jsonResponse({ detail: 'expired' }, 401);
    }
    if (request.url.endsWith('/auth/mobile/refresh')) {
      return jsonResponse({ detail: 'invalid refresh' }, 401);
    }
    throw new Error(`Unexpected request: ${request.url}`);
  });
  try {
    await assert.rejects(
      () => api.authApi.profile(),
      (error) => error.status === 401,
    );
    assert.equal(secure.map.has('hoopi_access_token'), false);
    assert.equal(secure.map.has('hoopi_refresh_token'), false);
    assert.equal(secure.map.has('hoopi_access_token_expiry'), false);
    assert.equal(secure.map.has('hoopi_workspace_id'), false);
    assert.equal(await api.getWorkspaceId(), null);
    assert.equal(signedOut, 1);
  } finally {
    fetchMock.restore();
  }
});

test('logout calls the mobile logout endpoint and clears local tokens', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  await api.tokenStore.save({
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    expires_in: 900,
  });
  await api.setWorkspace(9);
  const fetchMock = installFetch((request) => {
    if (request.url.endsWith('/auth/mobile/logout')) {
      assert.equal(request.method, 'POST');
      assert.deepEqual(request.body, { refresh_token: 'refresh-1' });
      return { ok: true, status: 204, json: async () => null };
    }
    throw new Error(`Unexpected request: ${request.url}`);
  });
  try {
    await api.authApi.logout();
    assert.equal(fetchMock.requests.length, 1);
    assert.equal(secure.map.has('hoopi_access_token'), false);
    assert.equal(secure.map.has('hoopi_refresh_token'), false);
    assert.equal(secure.map.has('hoopi_access_token_expiry'), false);
    assert.equal(secure.map.has('hoopi_workspace_id'), false);
  } finally {
    fetchMock.restore();
  }
});

test('logout still clears local tokens when the backend call fails and Google sign-out runs', async () => {
  const secure = createSecureStore();
  const api = loadApi(secure);
  await api.tokenStore.save({
    access_token: 'access-1',
    refresh_token: 'refresh-1',
    expires_in: 900,
  });
  const fetchMock = installFetch(() => jsonResponse({ detail: 'unavailable' }, 503));
  const google = loadGoogleSignIn();
  try {
    await api.authApi.logout();
    assert.equal(fetchMock.requests.length, 1);
    assert.equal(secure.map.has('hoopi_access_token'), false);
    assert.equal(secure.map.has('hoopi_refresh_token'), false);
    await google.mod.signOutGoogle();
    assert.equal(google.signOutCalls, 1);
  } finally {
    fetchMock.restore();
  }
});

test('missing native Google module in Expo Go shows a dev-build message without requiring the package', async () => {
  let packageRequires = 0;
  const dependencies = {
    'react-native': {
      Platform: { OS: 'android' },
      TurboModuleRegistry: { get: () => null },
    },
    'expo-constants': {
      __esModule: true,
      AppOwnership: { Expo: 'expo' },
      default: {
        appOwnership: 'expo',
        expoConfig: {
          extra: { googleWebClientId: 'test-web-client-id' },
        },
      },
    },
  };
  Object.defineProperty(dependencies, '@react-native-google-signin/google-signin', {
    get() {
      packageRequires += 1;
      throw new Error(
        "TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found.",
      );
    },
  });
  const google = load('lib/google-signin', dependencies);
  await assert.rejects(
    () => google.getGoogleIdToken(),
    /not available in Expo Go.*development build/i,
  );
  await google.signOutGoogle();
  assert.equal(packageRequires, 0);
});

test('missing native Google module in a stale build shows a rebuild message', async () => {
  const dependencies = {
    'react-native': {
      Platform: { OS: 'android' },
      TurboModuleRegistry: { get: () => ({}) },
    },
    'expo-constants': {
      __esModule: true,
      AppOwnership: { Expo: 'expo' },
      default: {
        appOwnership: 'standalone',
        expoConfig: {
          extra: { googleWebClientId: 'test-web-client-id' },
        },
      },
    },
  };
  Object.defineProperty(dependencies, '@react-native-google-signin/google-signin', {
    get() {
      throw new Error(
        "TurboModuleRegistry.getEnforcing(...): 'RNGoogleSignin' could not be found.",
      );
    },
  });
  const google = load('lib/google-signin', dependencies);
  await assert.rejects(
    () => google.getGoogleIdToken(),
    /Rebuild the app as a development build/i,
  );
  await google.signOutGoogle();
});
