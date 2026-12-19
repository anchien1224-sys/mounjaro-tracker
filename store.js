// 本機資料儲存（localStorage）+ 合併邏輯，雲端同步見 sync.js
const KEY = 'tirzlog-data-v1';
const listeners = new Set();

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function blank() {
  return { injections: [], bodies: [], purchases: [], settings: { updatedAt: 0 } };
}

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.injections)) return { ...blank(), ...d };
  } catch { /* ignore */ }
  return blank();
}

export const store = {
  data: load(),

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  /** source: 'local' 代表使用者操作（會觸發雲端上傳），'remote' 代表來自雲端 */
  commit(source = 'local') {
    localStorage.setItem(KEY, JSON.stringify(this.data));
    listeners.forEach((f) => f(source));
  },

  upsert(kind, rec) {
    rec.id ||= uid();
    rec.updatedAt = Date.now();
    const arr = this.data[kind];
    const i = arr.findIndex((r) => r.id === rec.id);
    if (i >= 0) arr[i] = rec;
    else arr.push(rec);
    this.commit();
  },

  /** 刪除用「墓碑」記錄，讓其他裝置同步時也會刪掉 */
  remove(kind, id) {
    const arr = this.data[kind];
    const i = arr.findIndex((r) => r.id === id);
    if (i < 0) return;
    arr[i] = { id, deleted: true, updatedAt: Date.now() };
    this.commit();
  },

  removeAll() {
    const now = Date.now();
    for (const k of ['injections', 'bodies', 'purchases']) {
      this.data[k] = this.data[k].map((r) => ({ id: r.id, deleted: true, updatedAt: now }));
    }
    this.commit();
  },

  setSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch, updatedAt: Date.now() };
    this.commit();
  },

  replace(data, source = 'local') {
    this.data = { ...blank(), ...data };
    this.commit(source);
  },
};

/** 以 id 合併兩份資料，同一筆取 updatedAt 較新者 */
export function merge(a, b) {
  const m = (k) => {
    const map = new Map();
    for (const r of [...(a?.[k] || []), ...(b?.[k] || [])]) {
      if (!r || !r.id) continue;
      const p = map.get(r.id);
      if (!p || (r.updatedAt || 0) > (p.updatedAt || 0)) map.set(r.id, r);
    }
    return [...map.values()].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  };
  const sa = a?.settings || {};
  const sb = b?.settings || {};
  return {
    injections: m('injections'),
    bodies: m('bodies'),
    purchases: m('purchases'),
    settings: (sb.updatedAt || 0) > (sa.updatedAt || 0) ? sb : sa,
  };
}
