// @vitest-environment node

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { AxiosError } from "axios";
import { test } from "vitest";

// Transpile the real client in memory: no backend, browser or extra test dependency.
let moduleId = 0;
async function moduleUrl(path, imports = {}) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  let output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  output = output
    .replaceAll("import.meta.env.VITE_API_URL", JSON.stringify("https://api.example.test"))
    .replaceAll("import.meta.env.BASE_URL", JSON.stringify("/"));
  const axiosUrl = pathToFileURL(resolve("node_modules/axios/index.js")).href;
  for (const [name, url] of Object.entries({ axios: axiosUrl, ...imports })) {
    output = output.replaceAll(`from "${name}"`, `from ${JSON.stringify(url)}`);
  }
  return `data:text/javascript;base64,${Buffer.from(`${output}\n// ${moduleId++}`).toString("base64")}`;
}

async function setup(handler) {
  const storage = new Map();
  const redirects = [];
  const calls = [];
  globalThis.sessionStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  };
  globalThis.window = {
    location: { origin: "https://front.example.test", pathname: "/account", assign: (url) => redirects.push(url) },
  };
  const apiUrl = await moduleUrl("../src/lib/api.ts");
  const client = await import(apiUrl);
  const auth = await import(await moduleUrl("../src/lib/auth.ts", { "./api": apiUrl }));
  client.api.defaults.adapter = async (config) => {
    calls.push({ url: config.url, authorization: config.headers.get("Authorization"), credentials: config.withCredentials });
    return handler(config);
  };
  return { ...client, auth, storage, redirects, calls };
}

function ok(config, data = {}) {
  return { config, data, headers: {}, status: 200, statusText: "OK" };
}

function fail(config, status = 401, headers = {}) {
  throw new AxiosError("Request failed", "ERR_BAD_REQUEST", config, undefined, {
    config, data: { detail: "Backend error" }, headers, status, statusText: "Error",
  });
}

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("expired access: 401 -> refresh with cookies -> replay with new access", async () => {
  const s = await setup((config) => config.url === "/users/token/refresh/"
    ? ok(config, { access: "fresh" })
    : config.headers.get("Authorization") === "Bearer fresh" ? ok(config) : fail(config));
  s.setAccessToken("expired");
  await s.api.get("/users/");
  assert.deepEqual(s.calls.map((call) => call.url), ["/users/", "/users/token/refresh/", "/users/"]);
  assert.equal(s.calls[1].credentials, true);
  assert.equal(s.calls[1].authorization, undefined);
  assert.equal(s.calls[2].authorization, "Bearer fresh");
  assert.equal(s.getAccessToken(), "fresh");
  assert.deepEqual(s.redirects, []);
});

test("simultaneous and late 401 responses share one refresh", async () => {
  const gate = deferred();
  const started = deferred();
  const lateResponse = deferred();
  const s = await setup(async (config) => {
    if (config.url === "/users/token/refresh/") {
      started.resolve();
      await gate.promise;
      return ok(config, { access: "fresh" });
    }
    if (config.headers.get("Authorization") === "Bearer fresh") return ok(config);
    if (config.url === "/late/") await lateResponse.promise;
    return fail(config);
  });
  s.setAccessToken("expired");
  const first = s.api.get("/users/");
  const second = s.api.get("/protected/");
  const late = s.api.get("/late/");
  await started.promise;
  gate.resolve();
  await Promise.all([first, second]);
  lateResponse.resolve();
  await late;
  assert.equal(s.calls.filter((call) => call.url === "/users/token/refresh/").length, 1);
  assert.equal(s.calls.length, 7);
});

test("failed refresh invalidates subscribers, clears access and redirects once", async () => {
  const gate = deferred();
  const started = deferred();
  const lateResponse = deferred();
  const s = await setup(async (config) => {
    if (config.url === "/users/token/refresh/") {
      started.resolve();
      await gate.promise;
    }
    if (config.url === "/late/") await lateResponse.promise;
    return fail(config);
  });
  s.setAccessToken("expired");
  let invalidations = 0;
  const unsubscribe = s.subscribeToSessionClear(() => { invalidations += 1; });
  const first = Promise.allSettled([s.api.get("/users/"), s.api.get("/protected/")]);
  const late = s.api.get("/late/");
  await started.promise;
  gate.resolve();
  await first;
  lateResponse.resolve();
  await assert.rejects(late);
  assert.equal(s.getAccessToken(), null);
  assert.equal(invalidations, 1);
  assert.deepEqual(s.redirects, ["/login"]);
  assert.equal(s.calls.filter((call) => call.url === "/users/token/refresh/").length, 1);
  unsubscribe();
});

test("a replay is attempted only once; login/logout/refresh never auto-refresh", async () => {
  const s = await setup((config) => config.url === "/users/token/refresh/"
    ? ok(config, { access: "fresh" }) : fail(config));
  s.setAccessToken("expired");
  await assert.rejects(s.api.get("/users/"));
  assert.equal(s.calls.length, 3);
  assert.deepEqual(s.redirects, []);
  for (const url of ["/users/login/", "/users/logout/", "/users/token/refresh/"]) {
    const excluded = await setup((config) => fail(config));
    excluded.setAccessToken("expired");
    await assert.rejects(excluded.api.post(url));
    assert.equal(excluded.calls.length, 1);
    assert.deepEqual(excluded.redirects, []);
  }
});

test("logout failure clears local session and blocks silent restore until login", async () => {
  const s = await setup((config) => fail(config, 503));
  s.setAccessToken("expired");
  await s.auth.logout();
  assert.equal(s.getAccessToken(), null);
  assert.equal(s.storage.get("logged_out"), "true");
  assert.equal(s.calls[0].authorization, undefined);
  assert.equal(s.calls[0].credentials, true);
  assert.equal(await s.refreshStoredAccessToken(), null);
  assert.equal(s.calls.length, 1);
  s.setAccessToken("new-login");
  assert.equal(s.storage.has("logged_out"), false);
});

test("logout waits for pending cookie rotation, which cannot restore access", async () => {
  const gate = deferred();
  const started = deferred();
  const s = await setup(async (config) => {
    if (config.url === "/users/token/refresh/") {
      started.resolve();
      await gate.promise;
      return ok(config, { access: "late-access" });
    }
    assert.equal(s.getAccessToken(), null);
    return ok(config);
  });
  s.setAccessToken("expired");
  const refresh = s.refreshStoredAccessToken();
  await started.promise;
  const logout = s.auth.logout();
  assert.equal(s.getAccessToken(), null);
  assert.equal(s.calls.length, 1);
  gate.resolve();
  await logout;
  assert.equal(await refresh, null);
  assert.equal(s.getAccessToken(), null);
  assert.deepEqual(s.calls.map((call) => call.url), ["/users/token/refresh/", "/users/logout/"]);
});

test("429 preserves the waiting time for public and authenticated calls", async () => {
  const s = await setup((config) => fail(config, 429, { "retry-after": "60" }));
  for (const call of [() => s.publicPost("/users/login/", {}), () => s.request("/contact/", { method: "POST" })]) {
    await assert.rejects(call(), (error) => error instanceof s.ApiError && error.code === "RATE_LIMITED"
      && error.retryAfterSeconds === 60 && error.message.includes("60 secondes"));
  }
  assert.equal(s.calls.length, 2);
  assert.deepEqual(s.redirects, []);
});

test("429 accepts an HTTP date and handles missing/invalid Retry-After", async () => {
  for (const retryAfter of [new Date(Date.now() + 60_000).toUTCString(), undefined, "invalid"]) {
    const s = await setup((config) => fail(config, 429, { "retry-after": retryAfter }));
    await assert.rejects(s.api.get("/users/"), (error) => {
      assert.equal(error.code, "RATE_LIMITED");
      if (retryAfter?.includes("GMT")) assert.ok(error.retryAfterSeconds > 0 && error.retryAfterSeconds <= 60);
      else assert.equal(error.retryAfterSeconds, undefined);
      return true;
    });
  }
});
