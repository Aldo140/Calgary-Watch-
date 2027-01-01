// In-memory stand-in for firebase-admin (app + firestore + messaging), used
// only by tests/email-v4-e2e.test.ts through hooks.mjs. State lives on
// globalThis.__E2E (seeded and dumped by preload.mjs). No network, ever.
const S = () => globalThis.__E2E;
const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const isPlain = (v) => v && typeof v === 'object' && !Array.isArray(v);

function deepMerge(into, from) {
  const out = { ...into };
  for (const [k, v] of Object.entries(from)) {
    if (v && v.__op === 'arrayRemove') { out[k] = (Array.isArray(out[k]) ? out[k] : []).filter((x) => !v.values.includes(x)); continue; }
    out[k] = isPlain(v) && isPlain(out[k]) ? deepMerge(out[k], v) : clone(v);
  }
  return out;
}

function coll(name) { const db = S().db; db[name] ??= {}; return db[name]; }

function snapOf(name, id) {
  const data = coll(name)[id];
  return { id, exists: data !== undefined, data: () => clone(data), ref: docRef(name, id) };
}

function docRef(name, id) {
  return {
    id,
    path: `${name}/${id}`,
    async get() { S().ops.push(['get', name, id]); return snapOf(name, id); },
    async set(data, opts) {
      S().ops.push(['set', name, id]);
      const c = coll(name);
      c[id] = opts?.merge && c[id] ? deepMerge(c[id], data) : deepMerge({}, data);
    },
    async update(data) {
      const c = coll(name);
      if (!c[id]) throw Object.assign(new Error('NOT_FOUND'), { code: 5 });
      c[id] = deepMerge(c[id], data);
    },
    async create(data) {
      S().ops.push(['create', name, id]);
      const c = coll(name);
      if (c[id] !== undefined) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
      c[id] = deepMerge({}, data);
    },
    async delete() { S().ops.push(['delete', name, id]); delete coll(name)[id]; },
  };
}

function matches(doc, [field, op, value]) {
  const has = Object.prototype.hasOwnProperty.call(doc, field);
  const v = doc[field];
  switch (op) {
    case '==': return value === null ? has && v === null : v === value;
    case 'in': return value.includes(v);
    case '>=': return v != null && v >= value;
    case '>': return v != null && v > value;
    case '<=': return v != null && v <= value;
    case '<': return v != null && v < value;
    case 'array-contains': return Array.isArray(v) && v.includes(value);
    default: throw new Error(`fake firestore: unsupported op ${op}`);
  }
}

function query(name, filters = [], order = null, max = null) {
  return {
    where: (f, op, v) => query(name, [...filters, [f, op, v]], order, max),
    orderBy: (f, dir = 'asc') => query(name, filters, [f, dir], max),
    limit: (n) => query(name, filters, order, n),
    doc: (id) => docRef(name, id ?? Math.random().toString(36).slice(2)),
    async add(data) { const id = Math.random().toString(36).slice(2); await docRef(name, id).set(data); return docRef(name, id); },
    async get() {
      S().ops.push(['query', name, JSON.stringify(filters)]);
      let ids = Object.keys(coll(name)).sort();
      ids = ids.filter((id) => filters.every((f) => matches(coll(name)[id], f)));
      if (order) {
        const [f, dir] = order;
        ids.sort((a, b) => ((coll(name)[a][f] ?? 0) - (coll(name)[b][f] ?? 0)) * (dir === 'desc' ? -1 : 1));
      }
      if (max != null) ids = ids.slice(0, max);
      const docs = ids.map((id) => snapOf(name, id));
      return { docs, size: docs.length, empty: docs.length === 0, forEach: (fn) => docs.forEach(fn) };
    },
  };
}

const firestore = { collection: (name) => query(name) };
const apps = [];
export function initializeApp(opts) { apps.push({ name: '[DEFAULT]', options: opts }); return apps[0]; }
export function getApps() { return apps; }
export function cert(x) { return x; }
export function getFirestore() { return firestore; }
export const FieldValue = { arrayRemove: (...values) => ({ __op: 'arrayRemove', values }) };
export function getMessaging() {
  return {
    async sendEachForMulticast(msg) {
      S().pushes.push(clone(msg));
      return { responses: msg.tokens.map(() => ({ success: true })) };
    },
  };
}
export default { initializeApp, getApps, cert, getFirestore, getMessaging, FieldValue };
