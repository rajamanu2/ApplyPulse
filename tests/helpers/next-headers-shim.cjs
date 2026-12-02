"use strict";

const { AsyncLocalStorage } = require("node:async_hooks");

if (!globalThis.__apcTestHeaderAls) {
  globalThis.__apcTestHeaderAls = new AsyncLocalStorage();
}

function getAls() {
  return globalThis.__apcTestHeaderAls;
}

function createCookieJar(initial) {
  const jar = new Map();
  if (initial) {
    for (const [k, v] of Object.entries(initial)) {
      jar.set(String(k), String(v));
    }
  }
  return jar;
}

function runWithRequestContext(ctx, fn) {
  const store = {
    cookies: ctx && ctx.cookies instanceof Map ? ctx.cookies : createCookieJar(),
    headers: ctx && ctx.headers instanceof Headers ? ctx.headers : new Headers(ctx && ctx.headers ? ctx.headers : undefined),
  };
  return getAls().run(store, fn);
}

async function cookies() {
  const store = getAls().getStore();
  if (!store) {
    throw new Error("`cookies` was called outside a request scope.");
  }
  const jar = store.cookies;
  return {
    get(name) {
      const key = String(name);
      if (!jar.has(key)) return undefined;
      return { name: key, value: jar.get(key) };
    },
    getAll() {
      return Array.from(jar.entries()).map(([name, value]) => ({ name, value }));
    },
    has(name) {
      return jar.has(String(name));
    },
    set(nameOrObj, value, opts) {
      let name;
      let val;
      let options = opts;
      if (nameOrObj && typeof nameOrObj === "object") {
        name = String(nameOrObj.name);
        val = String(nameOrObj.value ?? "");
        options = nameOrObj;
      } else {
        name = String(nameOrObj);
        val = String(value ?? "");
      }
      if (options && options.maxAge === 0) {
        jar.delete(name);
      } else {
        jar.set(name, val);
      }
    },
    delete(nameOrObj) {
      const name =
        nameOrObj && typeof nameOrObj === "object" ? String(nameOrObj.name) : String(nameOrObj);
      jar.delete(name);
    },
  };
}

async function headers() {
  const store = getAls().getStore();
  if (!store) {
    throw new Error("`headers` was called outside a request scope.");
  }
  return store.headers;
}

module.exports = {
  cookies,
  headers,
  createCookieJar,
  runWithRequestContext,
  default: {
    cookies,
    headers,
    createCookieJar,
    runWithRequestContext,
  },
};
