/* Admissions Review Round 2 — shared code for index.html and setup.html.
   Handles encryption and turning spreadsheet rows into applicant records.
   Nothing in here contains applicant data. */
(function (root) {
  'use strict';
  const C = (typeof crypto !== 'undefined' && crypto.subtle) ? crypto : require('crypto').webcrypto;
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const PBKDF2_ITER = 310000;

  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(str) {
    const s = atob(str), out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  const rand = n => C.getRandomValues(new Uint8Array(n));

  async function passwordKey(password, salt, iter) {
    const base = await C.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
    return C.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function subKeys(raw) {
    const base = await C.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
    const h = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc.encode(info) });
    return {
      payload: await C.subtle.deriveKey(h('arc2-payload'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
      notes: await C.subtle.deriveKey(h('arc2-notes'), base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
      noteId: await C.subtle.deriveKey(h('arc2-note-id'), base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'])
    };
  }
  async function seal(key, bytes, aad) {
    const iv = rand(12);
    const ct = new Uint8Array(await C.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, bytes));
    return { iv: b64(iv), ct: b64(ct) };
  }
  async function open(key, iv, ct, aad) {
    return new Uint8Array(await C.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(aad) }, key, unb64(ct)));
  }

  /* ---------- data file ---------- */
  async function buildDataFile(payload, passwords, rawKey) {
    rawKey = rawKey || rand(32);
    const slots = [];
    for (const [rid, pw] of Object.entries(passwords)) {
      const salt = rand(16);
      const k = await passwordKey(pw, salt, PBKDF2_ITER);
      const w = await seal(k, rawKey, 'slot:' + rid);
      slots.push({ rid, salt: b64(salt), iter: PBKDF2_ITER, iv: w.iv, wk: w.ct });
    }
    const keys = await subKeys(rawKey);
    const p = await seal(keys.payload, enc.encode(JSON.stringify(payload)), 'payload');
    return { format: 'arc2-v1', built: new Date().toISOString(), slots, iv: p.iv, ct: p.ct };
  }
  async function unlock(file, password) {
    for (const slot of file.slots) {
      try {
        const k = await passwordKey(password, unb64(slot.salt), slot.iter);
        const raw = await open(k, slot.iv, slot.wk, 'slot:' + slot.rid);
        return { rid: slot.rid, raw };
      } catch (e) { /* not this slot */ }
    }
    return null;
  }
  async function readPayload(file, raw) {
    const keys = await subKeys(raw);
    return { payload: JSON.parse(dec.decode(await open(keys.payload, file.iv, file.ct, 'payload'))), keys };
  }

  /* ---------- notes ---------- */
  async function noteDocId(keys, rid, appId) {
    const sig = new Uint8Array(await C.subtle.sign('HMAC', keys.noteId, enc.encode(rid + '|' + appId)));
    return rid + '_' + Array.from(sig.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  }
  async function sealNote(keys, docId, obj) {
    return seal(keys.notes, enc.encode(JSON.stringify(obj)), 'note:' + docId);
  }
  async function openNote(keys, docId, iv, ct) {
    return JSON.parse(dec.decode(await open(keys.notes, iv, ct, 'note:' + docId)));
  }

  /* ---------- spreadsheet rows -> applicant records ---------- */
  const COL = {
    id: ['slate application ref id', 'application ref id', 'slate app ref id'],
    first: ['first', 'first name'],
    preferred: ['preferred name', 'preferred'],
    last: ['last', 'last name'],
    queue: ['queue users', 'queue user', 'reviewers'],
    slateUrl: ['slate url', 'slate link', 'reader link'],
    decision: ['screening decision', 'screening decisions', 'round 1 screening decision']
  };
  function clean(v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/_x000D_/g, '').replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n').trim();
  }
  function slug(s) {
    return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40) || 'reviewer';
  }
  function findCol(headers, names) {
    const lower = headers.map(h => String(h).trim().toLowerCase());
    for (const n of names) { const i = lower.indexOf(n); if (i >= 0) return headers[i]; }
    return null;
  }
  /* Round 1 deny check, shared by setup.html and the review site.
     Looks only at the Screening Decision column (whatever is added after "Screening Decision" in
     its heading) for "Outright Deny" or "Likely Deny". */
  const DENY = /(outright|likely)[\s-]*deny/ig;
  function denyIn(text) {
    const t = String(text || '');
    let m;
    DENY.lastIndex = 0;
    while ((m = DENY.exec(t))) {
      const before = t.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
      if (!/\b(not|no|isn'?t)\s+(an?\s+)?$/.test(before)) return m[0].replace(/\s+/g, ' ');
    }
    return '';
  }
  const squash = h => String(h).toLowerCase().replace(/[^a-z0-9]/g, '');
  function denyColumns(headers) {
    return {
      decision: headers.find(h => /^(round1)?screeningdecisions?/.test(squash(h))) || null
    };
  }
  function denyReason(get, cols) {
    const d = cols.decision && denyIn(get(cols.decision));
    return d ? `${d} in Screening Decision` : '';
  }

  function rowsToPayload(headers, rows, meta) {
    const warnings = [];
    const col = {};
    for (const k of Object.keys(COL)) col[k] = findCol(headers, COL[k]);
    if (meta.queueCol && headers.includes(meta.queueCol)) col.queue = meta.queueCol;
    const missing = ['id', 'first', 'last', 'queue'].filter(k => !col[k]);
    if (missing.length) {
      const label = { id: 'Slate Application Ref ID', first: 'First', last: 'Last', queue: 'Queue Users (or choose the reviewer column)' };
      throw new Error('The spreadsheet is missing these columns: ' + missing.map(k => label[k]).join(', '));
    }
    const reviewers = new Map();
    const applicants = [];
    const seen = new Set();
    const excluded = [];
    const dcols = denyColumns(headers);
    rows.forEach((row, i) => {
      const id = clean(row[col.id]);
      if (!id) {
        if (headers.some(h => clean(row[h]))) warnings.push(`Row ${i + 2} has no Slate Application Ref ID and was skipped.`);
        return;
      }
      if (seen.has(id)) { warnings.push(`Slate Application Ref ID ${id} appears more than once; only the first row was kept.`); return; }
      seen.add(id);
      // Applicants screened out in Round 1 are left out of the applicant file entirely.
      const why = meta.excludeDenied !== false ? denyReason(h => clean(row[h]), dcols) : '';
      if (why) {
        excluded.push({ id, name: `${clean(row[col.preferred] || '') || clean(row[col.first])} ${clean(row[col.last])}`.trim(), decision: why });
        return;
      }
      const queue = [];
      clean(row[col.queue]).split(/[,;|/\n]|\s+and\s+|\s&\s/).map(s => s.trim()).filter(Boolean).forEach(name => {
        const rid = slug(name);
        if (!reviewers.has(rid)) reviewers.set(rid, { id: rid, name, count: 0 });
        reviewers.get(rid).count++;
        if (!queue.includes(rid)) queue.push(rid);
      });
      if (!queue.length) warnings.push(`${clean(row[col.first])} ${clean(row[col.last])} has no one in Queue Users, so they appear only under other applicants.`);
      const f = {};
      headers.forEach(h => { const v = clean(row[h]); if (v) f[h] = v; });
      applicants.push({
        id, queue,
        first: clean(row[col.first]),
        preferred: col.preferred ? clean(row[col.preferred]) : '',
        last: clean(row[col.last]),
        slateUrl: col.slateUrl ? clean(row[col.slateUrl]) : '',
        f
      });
    });
    applicants.sort((a, b) => (a.last + ' ' + a.first).localeCompare(b.last + ' ' + b.first));
    return {
      payload: {
        source: meta.source || '', built: new Date().toISOString(),
        columns: headers.map(String),
        roles: { id: col.id, first: col.first, preferred: col.preferred, last: col.last, queue: col.queue, slateUrl: col.slateUrl },
        reviewers: Array.from(reviewers.values()),
        applicants
      },
      warnings, excluded, decisionCol: dcols.decision
    };
  }

  const api = { denyIn, denyColumns, denyReason, b64, unb64, buildDataFile, unlock, readPayload, subKeys, noteDocId, sealNote, openNote, rowsToPayload, slug, ADMIN_ID: 'program-admin', SHARED_ID: 'reviewers' };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ARC = api;
})(typeof window !== 'undefined' ? window : globalThis);
