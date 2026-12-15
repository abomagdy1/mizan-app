/* MIZAN — التخزين المحلي
 * IndexedDB أولًا، ثم localStorage، ثم الذاكرة. كل حاجة على الجهاز.
 * نسخة احتياطية مشفّرة بـ AES-GCM-256 ومفتاح مشتق من كلمة سر بـ PBKDF2.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.MZ = window.MZ || {}; window.MZ.store = api; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DB_NAME = 'mizan';
  const DB_VERSION = 1;
  const STORE = 'kv';
  const KEY = 'state';
  const LS_KEY = 'mizan.state.v1';

  let backend = 'memory';
  let dbp = null;
  let memory = null;

  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') return reject(new Error('no-idb'));
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { return reject(e); }
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('idb-error')); };
      req.onblocked = function () { reject(new Error('idb-blocked')); };
      setTimeout(function () { reject(new Error('idb-timeout')); }, 4000);
    });
    return dbp;
  }

  function idbGet() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(KEY);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { reject(req.error); };
      });
    });
  }

  function idbSet(value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(value, KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
        tx.onabort = function () { reject(tx.error); };
      });
    });
  }

  function idbClear() {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(KEY);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error); };
      });
    });
  }

  function lsGet() {
    try { const v = localStorage.getItem(LS_KEY); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function lsSet(value) {
    try { localStorage.setItem(LS_KEY, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function lsClear() {
    try { localStorage.removeItem(LS_KEY); return true; } catch (e) { return false; }
  }

  async function init() {
    try {
      const v = await idbGet();
      backend = 'idb';
      return { state: v, backend: backend };
    } catch (e) {
      backend = 'none-idb';
    }
    const lv = lsGet();
    if (lv) { backend = 'localStorage'; return { state: lv, backend: backend }; }
    // اختبار كتابة فعلية
    const probe = { probe: Date.now() };
    if (lsSet(probe) && lsGet() && lsGet().probe) {
      lsClear();
      backend = 'localStorage';
      return { state: null, backend: backend };
    }
    backend = 'memory';
    return { state: null, backend: backend };
  }

  let pending = null;
  let timer = null;

  async function write(value) {
    if (backend === 'idb') {
      try { await idbSet(value); return true; } catch (e) { /* ينزل للمسار الأقل */ }
    }
    if (lsSet(value)) { if (backend === 'memory') backend = 'localStorage'; return true; }
    memory = value;
    return false;
  }

  function save(value) {
    pending = value;
    if (timer) return;
    timer = setTimeout(function () {
      timer = null;
      const v = pending;
      pending = null;
      write(v).catch(function () {});
    }, 120);
  }

  async function saveNow(value) {
    pending = null;
    if (timer) { clearTimeout(timer); timer = null; }
    return write(value);
  }

  async function clearAll() {
    try { await idbClear(); } catch (e) {}
    lsClear();
    memory = null;
  }

  function currentBackend() { return backend; }

  /* ---------------- تشفير النسخة الاحتياطية ---------------- */

  function b64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function unb64(str) {
    const bin = atob(str);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  const ITERATIONS = 150000;

  async function deriveKey(passphrase, salt) {
    const enc = new TextEncoder();
    const material = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' },
      material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']
    );
  }

  async function encryptBackup(state, passphrase) {
    if (!passphrase || String(passphrase).length < 6) throw new Error('كلمة السر لازم 6 حروف على الأقل');
    if (!crypto.subtle) throw new Error('التشفير مش مدعوم في المتصفح ده');
    const enc = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(passphrase, salt);
    const data = enc.encode(JSON.stringify(state));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data);
    return JSON.stringify({
      app: 'MIZAN', format: 'mizan-backup', version: 1,
      alg: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iterations: ITERATIONS,
      salt: b64(salt), iv: b64(iv), data: b64(ct),
      createdAt: new Date().toISOString()
    }, null, 2);
  }

  async function decryptBackup(text, passphrase) {
    let payload;
    try { payload = JSON.parse(text); } catch (e) { throw new Error('الملف مش نسخة MIZAN صالحة'); }
    if (!payload || payload.format !== 'mizan-backup') throw new Error('الملف مش نسخة MIZAN صالحة');
    const salt = unb64(payload.salt);
    const iv = unb64(payload.iv);
    const ct = unb64(payload.data);
    const key = await deriveKey(passphrase, salt);
    let plain;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    } catch (e) {
      throw new Error('كلمة السر غلط أو الملف تالف');
    }
    const json = new TextDecoder().decode(plain);
    return JSON.parse(json);
  }

  async function hashPin(pin) {
    const enc = new TextEncoder();
    const digest = await crypto.subtle.digest('SHA-256', enc.encode('mizan::' + pin));
    return b64(digest);
  }

  // لو التطبيق اتقفل أو اتصغر قبل ما الـdebounce يخلص، اكتب فورًا
  if (typeof document !== 'undefined') {
    const flush = function () { if (pending) { const v = pending; pending = null; write(v).catch(function () {}); } };
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
    window.addEventListener('pagehide', flush);
  }

  return {
    init: init,
    save: save,
    saveNow: saveNow,
    clearAll: clearAll,
    backend: currentBackend,
    encryptBackup: encryptBackup,
    decryptBackup: decryptBackup,
    hashPin: hashPin
  };
});
