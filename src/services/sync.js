// تنفيذ المزامنة مع السحابة: نجيب كل سجلات المستخدم، نحسب الخطة (syncPlan)، ونرفع وننزل.
// كميات البيانات صغيرة (ضمانات شخص/عائلة) فالمزامنة الكاملة كل مرة بسيطة وموثوقة.

import { db, uuid } from '../db/db.js';
import { updateSettings } from '../db/settingsRepo.js';
import { planSync, toRemote } from '../lib/syncPlan.js';
import { getCloud, getSession } from './cloud.js';
import { reportError } from './errorReport.js';

const BUCKET = 'images';
let running = null;
let suppressHooks = false;

/** يرجع { pushed, pulled, deleted } أو { skipped: true } لو مو مسجّل دخول */
export function syncNow() {
  running ??= doSync().finally(() => (running = null));
  return running;
}

async function doSync() {
  const session = await getSession();
  if (!session) return { skipped: true };
  if (!navigator.onLine) throw new Error('offline');
  const sb = await getCloud();
  const uid = session.user.id;

  // 1) كل سجلات المستخدم من السحابة
  const remote = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('records').select('kind,sync_id,data,deleted,updated_at').range(from, from + 999);
    if (error) throw error;
    remote.push(...data);
    if (data.length < 1000) break;
  }

  // 2) البيانات المحلية والخطة
  const [warranties, claims, images, deletions] = await Promise.all([db.warranties.toArray(), db.claims.toArray(), db.images.toArray(), db.deletions.toArray()]);
  const plan = planSync({ warranties, claims, images, deletions }, remote);
  const syncOfWarranty = new Map(warranties.map((w) => [w.id, w.syncId]));

  // 3) الرفع (الصور: نرفع الملف أول وبعدين السطر)
  const rows = [];
  for (const { kind, rec } of plan.push) {
    if (kind === 'image') {
      if (!rec.blob) continue;
      const { error } = await sb.storage.from(BUCKET).upload(`${uid}/${rec.syncId}`, rec.blob, { upsert: true, contentType: rec.blob.type || 'image/jpeg' });
      if (error) continue; // نحاول المرة الجاية
    }
    rows.push({ ...toRemote(kind, rec, { warrantySyncId: syncOfWarranty.get(rec.warrantyId) }), user_id: uid });
  }
  for (const d of plan.pushDeletes) {
    rows.push({ user_id: uid, kind: d.kind, sync_id: d.syncId, data: {}, deleted: true, updated_at: d.at });
    if (d.kind === 'image') await sb.storage.from(BUCKET).remove([`${uid}/${d.syncId}`]);
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from('records').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,sync_id' });
    if (error) throw error;
  }

  // 4) التنزيل (الصور نحمّلها قبل معاملة قاعدة البيانات)
  const blobs = new Map();
  for (const r of plan.pull.filter((r) => r.kind === 'image')) {
    const { data, error } = await sb.storage.from(BUCKET).download(`${uid}/${r.sync_id}`);
    if (!error && data) blobs.set(r.sync_id, data.type ? data : new Blob([data], { type: r.data.type }));
  }

  suppressHooks = true;
  try {
    await db.transaction('rw', db.warranties, db.claims, db.images, async () => {
      const idOf = new Map((await db.warranties.toArray()).map((w) => [w.syncId, w.id]));
      for (const r of plan.pull) {
        if (r.kind === 'warranty') {
          const { id: _ignore, ...data } = r.data;
          const existing = idOf.get(r.sync_id);
          const id = existing ? (await db.warranties.put({ ...data, syncId: r.sync_id, id: existing }), existing) : await db.warranties.add({ ...data, syncId: r.sync_id });
          idOf.set(r.sync_id, id);
        } else if (r.kind === 'claim') {
          const warrantyId = idOf.get(r.data.warrantySyncId);
          if (!warrantyId) continue;
          const { warrantySyncId, id: _i, ...data } = r.data;
          const existing = await db.claims.where('syncId').equals(r.sync_id).first();
          await db.claims.put({ ...data, syncId: r.sync_id, warrantyId, ...(existing ? { id: existing.id } : {}) });
        } else if (r.kind === 'image') {
          const warrantyId = idOf.get(r.data.warrantySyncId);
          const blob = blobs.get(r.sync_id);
          if (!warrantyId || !blob) continue;
          await db.images.add({ warrantyId, kind: r.data.kind, ...(r.data.claimSyncId ? { claimSyncId: r.data.claimSyncId } : {}), blob, syncId: r.sync_id, createdAt: r.data.createdAt });
        }
      }
      for (const d of plan.pullDeletes) {
        if (d.kind === 'warranty') {
          const w = await db.warranties.where('syncId').equals(d.syncId).first();
          if (!w) continue;
          await db.images.where('warrantyId').equals(w.id).delete();
          await db.claims.where('warrantyId').equals(w.id).delete();
          await db.warranties.delete(w.id);
        } else if (d.kind === 'claim') await db.claims.where('syncId').equals(d.syncId).delete();
        else if (d.kind === 'image') await db.images.where('syncId').equals(d.syncId).delete();
      }
    });
  } finally {
    suppressHooks = false;
  }

  const result = { pushed: rows.length, pulled: plan.pull.length, deleted: plan.pullDeletes.length };
  await updateSettings({ sync: { lastSyncAt: new Date().toISOString(), lastError: null } });
  return result;
}

// ===== مزامنة تلقائية: بعد أي تعديل (بعد ثواني)، وعند فتح التطبيق والرجوع له، وكل 5 دقائق =====

let timer = null;
export function scheduleSync(delay = 4000) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    syncNow().catch(async (e) => {
      if (e?.message === 'offline') return;
      reportError(e, 'sync');
      await updateSettings({ sync: { lastSyncAt: null, lastError: String(e?.message ?? e) } }).catch(() => {});
    });
  }, delay);
}

let started = false;
export function startAutoSync() {
  if (started) return;
  started = true;
  for (const table of [db.warranties, db.claims, db.images]) {
    const hook = () => {
      if (!suppressHooks) scheduleSync();
    };
    table.hook('creating', hook);
    table.hook('updating', hook);
    table.hook('deleting', hook);
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && scheduleSync(500));
  window.addEventListener('online', () => scheduleSync(500));
  setInterval(() => document.visibilityState === 'visible' && scheduleSync(0), 5 * 60_000);
  scheduleSync(800);
}

export { uuid };
