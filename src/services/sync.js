// تنفيذ المزامنة مع السحابة: نجيب كل سجلات المستخدم، نحسب الخطة (syncPlan)، ونرفع وننزل.
// كميات البيانات صغيرة (ضمانات شخص/عائلة) فالمزامنة الكاملة كل مرة بسيطة وموثوقة.

import { db, uuid } from '../db/db.js';
import { loadSettings, updateSettings } from '../db/settingsRepo.js';
import { wipeLocalData } from './localData.js';
import { planSync, toRemote } from '../lib/syncPlan.js';
import { imagePath, reconcileFamily } from '../lib/familySync.js';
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
  return syncWith(await getCloud(), session.user.id);
}

/** المزامنة نفسها (منفصلة عشان نختبرها بعميل Supabase وهمي) */
export async function syncWith(sb, uid) {
  // ننتظر المستخدم يقرر وش يسوي بضمانات أضافها قبل تسجيل الدخول
  if ((await loadSettings()).sync?.guestPending) return { skipped: true, reason: 'guest-pending' };
  // بيانات الجهاز لحساب ثاني (دخلنا بحساب مختلف): ما نخلطها، نمسحها (هي محفوظة في حساب صاحبها)
  const owner = (await loadSettings()).sync?.uid;
  if (owner && owner !== uid) {
    suppressHooks = true;
    try {
      await wipeLocalData();
    } finally {
      suppressHooks = false;
    }
  }

  // 0) عائلتي الحالية (لو الجدول مو موجود للحين — قبل تشغيل family.sql — نعتبر بدون عائلة)
  let householdId = null;
  const { data: membership, error: memberError } = await sb.from('household_members').select('household_id').eq('user_id', uid).maybeSingle();
  if (memberError && !/household_members|PGRST205|42P01/.test(`${memberError.code} ${memberError.message}`)) throw memberError;
  householdId = membership?.household_id ?? null;
  const familyEnabled = !memberError;

  // 1) كل السجلات اللي أقدر أشوفها (حقي + المشترك مع العائلة)
  const columns = familyEnabled ? 'kind,sync_id,data,deleted,updated_at,user_id,household_id' : 'kind,sync_id,data,deleted,updated_at,user_id';
  const remote = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('records').select(columns).range(from, from + 999);
    if (error) throw error;
    remote.push(...data);
    if (data.length < 1000) break;
  }

  // 2) نرتّب البيانات المحلية حسب العضوية (طلعت من عائلة، عضو ألغى مشاركة…)
  let [warranties, claims, images, deletions] = await Promise.all([db.warranties.toArray(), db.claims.toArray(), db.images.toArray(), db.deletions.toArray()]);
  const family = reconcileFamily({ warranties, claims, images, remote, uid, householdId });
  if (family.deleteWarranties.length || family.clearWarranties.length) {
    suppressHooks = true;
    try {
      await db.transaction('rw', db.warranties, db.claims, db.images, async () => {
        for (const id of family.deleteWarranties) {
          await db.images.where('warrantyId').equals(id).delete();
          await db.claims.where('warrantyId').equals(id).delete();
          await db.warranties.delete(id);
        }
        const now = new Date().toISOString();
        for (const id of family.clearWarranties) await db.warranties.update(id, { householdId: null, updatedAt: now });
      });
    } finally {
      suppressHooks = false;
    }
    [warranties, claims, images] = await Promise.all([db.warranties.toArray(), db.claims.toArray(), db.images.toArray()]);
  }
  const plan = planSync({ warranties, claims, images, deletions }, remote);
  const wById = new Map(warranties.map((w) => [w.id, w]));
  const remoteBy = new Map(remote.map((r) => [r.sync_id, r]));
  const ctxOf = (kind, rec) => {
    const w = kind === 'warranty' ? rec : wById.get(rec.warrantyId);
    const owner = w?.ownerId ?? uid;
    const household = familyEnabled ? w?.householdId ?? null : null;
    return { owner, household, warrantySyncId: w?.syncId };
  };

  // 3) الرفع (الصور: نرفع الملف أول وبعدين السطر) + المطالبات/الصور اللي تغيّرت عائلتها
  const rows = [];
  const toPush = [...plan.push];
  const pushed = new Set(toPush.map((x) => x.rec.syncId));
  for (const d of family.drift) if (!pushed.has(d.rec.syncId)) toPush.push(d);
  const oldPaths = new Map(family.drift.filter((d) => d.oldPath).map((d) => [d.rec.syncId, d.oldPath]));
  for (const { kind, rec } of toPush) {
    const c = ctxOf(kind, rec);
    let path;
    if (kind === 'image') {
      if (!rec.blob) continue;
      path = imagePath(rec.syncId, c.household, c.owner);
      const { error } = await sb.storage.from(BUCKET).upload(path, rec.blob, { upsert: true, contentType: rec.blob.type || 'image/jpeg' });
      if (error) continue; // نحاول المرة الجاية
      const old = oldPaths.get(rec.syncId);
      if (old && old !== path) await sb.storage.from(BUCKET).remove([old]).catch(() => {});
    }
    const row = { ...toRemote(kind, rec, { warrantySyncId: c.warrantySyncId, householdId: c.household, path }), user_id: c.owner };
    if (!familyEnabled) delete row.household_id;
    rows.push(row);
  }
  for (const d of plan.pushDeletes) {
    const r = remoteBy.get(d.syncId);
    const row = { user_id: r?.user_id ?? uid, kind: d.kind, sync_id: d.syncId, data: {}, deleted: true, updated_at: d.at };
    if (familyEnabled) row.household_id = r?.household_id ?? null;
    rows.push(row);
    if (d.kind === 'image') await sb.storage.from(BUCKET).remove([r?.data?.path ?? `${r?.user_id ?? uid}/${d.syncId}`]).catch(() => {});
  }
  const onConflict = familyEnabled ? 'sync_id' : 'user_id,sync_id';
  const foreign = new Set(); // سجلات موجودة في السحابة لحساب ثاني (بيانات انخلطت في الجهاز قبل) — نشيلها من الجهاز
  for (let i = 0; i < rows.length; i += 200) {
    const batch = rows.slice(i, i + 200);
    const { error } = await sb.from('records').upsert(batch, { onConflict });
    if (!error) continue;
    if (!isRlsError(error)) throw error;
    for (const row of batch) {
      const { error: e } = await sb.from('records').upsert([row], { onConflict });
      if (e && isRlsError(e)) foreign.add(row.sync_id);
      else if (e) throw e;
    }
  }
  if (foreign.size) {
    suppressHooks = true;
    try {
      await db.transaction('rw', db.warranties, db.claims, db.images, async () => {
        for (const w of await db.warranties.toArray()) {
          if (!foreign.has(w.syncId)) continue;
          await db.images.where('warrantyId').equals(w.id).delete();
          await db.claims.where('warrantyId').equals(w.id).delete();
          await db.warranties.delete(w.id);
        }
        for (const c of await db.claims.toArray()) if (foreign.has(c.syncId)) await db.claims.delete(c.id);
        for (const im of await db.images.toArray()) if (foreign.has(im.syncId)) await db.images.delete(im.id);
      });
    } finally {
      suppressHooks = false;
    }
  }

  // 4) التنزيل (الصور نحمّلها قبل معاملة قاعدة البيانات)
  const blobs = new Map();
  for (const r of plan.pull.filter((r) => r.kind === 'image')) {
    const { data, error } = await sb.storage.from(BUCKET).download(r.data?.path ?? `${r.user_id ?? uid}/${r.sync_id}`);
    if (!error && data) blobs.set(r.sync_id, data.type ? data : new Blob([data], { type: r.data.type }));
  }
  const familyFields = (r) => ({ ownerId: r.user_id ?? uid, householdId: r.household_id ?? null });

  suppressHooks = true;
  try {
    await db.transaction('rw', db.warranties, db.claims, db.images, async () => {
      const idOf = new Map((await db.warranties.toArray()).map((w) => [w.syncId, w.id]));
      for (const r of plan.pull) {
        if (r.kind === 'warranty') {
          const { id: _ignore, ...data } = r.data;
          const existing = idOf.get(r.sync_id);
          const rec = { ...data, ...familyFields(r), syncId: r.sync_id };
          const id = existing ? (await db.warranties.put({ ...rec, id: existing }), existing) : await db.warranties.add(rec);
          idOf.set(r.sync_id, id);
        } else if (r.kind === 'claim') {
          const warrantyId = idOf.get(r.data.warrantySyncId);
          if (!warrantyId) continue;
          const { warrantySyncId, id: _i, ...data } = r.data;
          const existing = await db.claims.where('syncId').equals(r.sync_id).first();
          await db.claims.put({ ...data, ...familyFields(r), syncId: r.sync_id, warrantyId, ...(existing ? { id: existing.id } : {}) });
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

  const result = { removedForeign: foreign.size, pushed: rows.length - foreign.size, pulled: plan.pull.length, deleted: plan.pullDeletes.length + family.deleteWarranties.length };
  await updateSettings({ sync: { lastSyncAt: new Date().toISOString(), lastError: null, uid } });
  return result;
}

const isRlsError = (e) => e?.code === '42501' || /row-level security|rls/i.test(String(e?.message ?? ''));

// ===== مزامنة تلقائية: بعد أي تعديل (بعد ثواني)، وعند فتح التطبيق والرجوع له، وكل 5 دقائق =====

let timer = null;
export function scheduleSync(delay = 4000) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    syncNow().catch(async (e) => {
      if (e?.message === 'offline') return;
      reportError(e, 'sync');
      // نحافظ على صاحب البيانات (uid) حتى لو فشلت المزامنة
      const prev = (await loadSettings().catch(() => ({}))).sync ?? {};
      await updateSettings({ sync: { ...prev, lastError: String(e?.message ?? e) } }).catch(() => {});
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
