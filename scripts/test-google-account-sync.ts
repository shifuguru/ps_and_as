/**
 * Google account id helpers + status gating.
 * Run: npx tsx ./scripts/test-google-account-sync.ts
 */
import assert from "assert";
import Module from "module";

const originalLoad = (Module as unknown as { _load: Function })._load;
const platform = { OS: "web", select: (x: Record<string, unknown>) => x[platform.OS] };
let secureSession: string | null = null;
let nativeClientId = "";
let nativeSignInCancelled = false;
let nativePlayServicesAvailable = true;
let nativeIdToken: string | null = "id-token";
(Module as unknown as { _load: Function })._load = function (
  request: string,
  parent: unknown,
  isMain: boolean,
) {
  if (request === "react-native") {
    return { Platform: platform };
  }
  if (request === "expo-secure-store") {
    return {
      getItemAsync: async () => secureSession,
      setItemAsync: async (_key: string, value: string) => { secureSession = value; },
    };
  }
  if (request === "@react-native-google-signin/google-signin") {
    return {
      GoogleSignin: {
        configure: ({ webClientId }: { webClientId: string }) => { nativeClientId = webClientId; },
        hasPlayServices: async () => nativePlayServicesAvailable,
        signIn: async () => nativeSignInCancelled
          ? { type: "cancelled", data: null }
          : { type: "success", data: { user: { id: "android-sub", name: "Player", email: "player@example.test" }, idToken: nativeIdToken } },
      },
    };
  }
  if (request === "../config/server") {
    return { getServerUrl: () => "https://example.test" };
  }
  return originalLoad.apply(this, [request, parent, isMain]);
};

async function run() {
  const prev = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  const {
    getGoogleAccountSyncStatus,
    getGoogleSignInButtonLabel,
    getGoogleWebClientId,
    getGoogleSessionIdToken,
    exchangeGoogleIdTokenForSession,
    parseGoogleSub,
    requestGoogleAccountLink,
    toGoogleAccountId,
  } = await import("../src/services/googleAccountSync");

  assert.strictEqual(getGoogleWebClientId(), null);
  assert.strictEqual(getGoogleAccountSyncStatus(), "coming_soon");
  assert.ok(getGoogleSignInButtonLabel().toLowerCase().includes("soon"));

  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID =
    "123456789-test.apps.googleusercontent.com";
  assert.strictEqual(
    getGoogleWebClientId(),
    "123456789-test.apps.googleusercontent.com",
  );
  assert.strictEqual(getGoogleAccountSyncStatus(), "ready");
  assert.strictEqual(getGoogleSignInButtonLabel(), "Continue with Google");

  // Runtime inject (GitHub Pages index.html) wins over env when both exist.
  (globalThis as { __PS_AND_AS_GOOGLE_WEB_CLIENT_ID__?: string }).__PS_AND_AS_GOOGLE_WEB_CLIENT_ID__ =
    "runtime-client.apps.googleusercontent.com";
  assert.strictEqual(
    getGoogleWebClientId(),
    "runtime-client.apps.googleusercontent.com",
  );
  delete (globalThis as { __PS_AND_AS_GOOGLE_WEB_CLIENT_ID__?: string })
    .__PS_AND_AS_GOOGLE_WEB_CLIENT_ID__;

  assert.strictEqual(toGoogleAccountId("abc123"), "google:abc123");
  assert.strictEqual(parseGoogleSub("google:abc123"), "abc123");
  assert.strictEqual(parseGoogleSub("install-xyz"), null);

  platform.OS = "android";
  assert.strictEqual(getGoogleAccountSyncStatus(), "ready");
  assert.deepStrictEqual(await requestGoogleAccountLink(), {
    accountId: "google:android-sub",
    email: "player@example.test",
    displayName: "Player",
    idToken: "id-token",
  });
  assert.strictEqual(nativeClientId, "123456789-test.apps.googleusercontent.com");
  nativeSignInCancelled = true;
  assert.strictEqual(await requestGoogleAccountLink(), null);
  nativeSignInCancelled = false;
  nativePlayServicesAvailable = false;
  await assert.rejects(requestGoogleAccountLink(), /Play services are unavailable/);
  nativePlayServicesAvailable = true;
  nativeIdToken = null;
  await assert.rejects(requestGoogleAccountLink(), /did not return an account or ID token/);
  secureSession = JSON.stringify({ accountId: "google:android-sub", sessionToken: "stored-session" });
  assert.strictEqual(await getGoogleSessionIdToken(), "stored-session");

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    accountId: "google:android-sub",
    sessionToken: "new-session",
  }), { status: 200 });
  await assert.rejects(
    exchangeGoogleIdTokenForSession("id-token", "google:other"),
    /does not match/,
  );
  assert.strictEqual(await getGoogleSessionIdToken(), "stored-session");
  await exchangeGoogleIdTokenForSession("id-token", "google:android-sub");
  assert.strictEqual(await getGoogleSessionIdToken(), "new-session");
  assert.strictEqual(JSON.parse(secureSession!).sessionToken, "new-session");
  globalThis.fetch = originalFetch;
  delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  assert.strictEqual(getGoogleAccountSyncStatus(), "coming_soon");
  platform.OS = "ios";
  assert.strictEqual(getGoogleAccountSyncStatus(), "unavailable");

  const {
    parseGoogleSub: serverParse,
    readAllowedAudiences,
  } = require("../server/googleAuth");
  assert.strictEqual(serverParse("google:sub1"), "sub1");
  assert.strictEqual(serverParse("hw-1234"), null);

  process.env.GOOGLE_CLIENT_ID = "aud-a, aud-b";
  assert.deepStrictEqual(readAllowedAudiences(), ["aud-a", "aud-b"]);

  if (prev === undefined) delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  else process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = prev;
  delete process.env.GOOGLE_CLIENT_ID;

  console.log("test-google-account-sync: all assertions passed");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
