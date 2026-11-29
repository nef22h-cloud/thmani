// منطق المزامنة السحابية (صافي، بدون شبكة) — "آخر تعديل يفوز".
//
// السحابة: جدول records فيه سطر لكل سجل: { kind, sync_id, data, deleted, updated_at }
// الجهاز: جداول Dexie (warranties / claims / images) + جدول deletions للحذف.
// نقارن كل سجل بالـ syncId: الأحدث يفوز، والحذف يُعامل كتعديل بتاريخ الحذف.

export const KIND_BY_TABLE = { warranties: 'warranty', claims: 'claim', images: 'image' };

const t = (iso) => (iso ? Date.parse(iso) || 0 : 0);

/** سجل محلي → سطر في السحابة */
export function toRemote(kind, rec, ctx = {}) {
  const household_id = ctx.householdId ?? null;
  if (kind === 'warranty') {
    const { id, ownerId, householdId, ...data } = rec;
    return { kind, sync_id: rec.syncId, data, deleted: false, updated_at: rec.updatedAt ?? rec.createdAt, household_id };
  }
  if (kind === 'claim') {
    const { id, warrantyId, ownerId, householdId, ...data } = rec;
    return { kind, sync_id: rec.syncId, data: { ...data, warrantySyncId: ctx.warrantySyncId }, deleted: false, updated_at: rec.updatedAt ?? rec.createdAt, household_id };
  }
  if (kind === 'image') {
    // الصورة نفسها في التخزين؛ هنا بياناتها بس
    return {
      kind,
      sync_id: rec.syncId,
      data: {
        kind: rec.kind,
        claimSyncId: rec.claimSyncId ?? null,
        warrantySyncId: ctx.warrantySyncId,
        type: rec.blob?.type || rec.type || 'image/jpeg',
        createdAt: rec.createdAt,
        ...(ctx.path ? { path: ctx.path } : {}),
      },
      deleted: false,
      updated_at: rec.createdAt,
      household_id,
    };
  }
  throw new Error(`unknown kind ${kind}`);
}

/**
 * يحسب وش لازم يصير.
 * local: { warranties, claims, images, deletions }  remote: [records]
 * يرجع:
 *  push:   [{ kind, rec }]                 سجلات محلية نرفعها (أحدث أو مو موجودة فوق)
 *  pushDeletes: [{ kind, syncId, at }]     حذف محلي نرفعه
 *  pull:   [record]                        سجلات من السحابة ننزلها (أحدث أو مو موجودة عندنا)
 *  pullDeletes: [{ kind, syncId }]         حذف من السحابة ننفذه محلياً
 */
export function planSync(local, remote) {
  const plan = { push: [], pushDeletes: [], pull: [], pullDeletes: [] };
  const remoteBy = new Map(remote.map((r) => [r.sync_id, r]));
  const deletedAt = new Map();
  for (const d of local.deletions ?? []) {
    if (!d.syncId) continue;
    if (t(d.deletedAt) > t(deletedAt.get(d.syncId)?.deletedAt)) deletedAt.set(d.syncId, d);
  }
  const seen = new Set();

  const tables = [
    ['warranty', local.warranties ?? [], (r) => r.updatedAt ?? r.createdAt],
    ['claim', local.claims ?? [], (r) => r.updatedAt ?? r.createdAt],
    ['image', local.images ?? [], (r) => r.createdAt],
  ];
  for (const [kind, list, stamp] of tables) {
    for (const rec of list) {
      if (!rec.syncId) continue;
      seen.add(rec.syncId);
      const r = remoteBy.get(rec.syncId);
      if (!r) plan.push.push({ kind, rec });
      else if (r.deleted) {
        // انحذف من جهاز ثاني: نحذفه هنا، إلا لو عدّلناه بعد الحذف
        if (t(stamp(rec)) > t(r.updated_at)) plan.push.push({ kind, rec });
        else plan.pullDeletes.push({ kind, syncId: rec.syncId });
      } else if (t(stamp(rec)) > t(r.updated_at)) plan.push.push({ kind, rec });
      else if (t(r.updated_at) > t(stamp(rec)) && kind !== 'image') plan.pull.push(r);
    }
  }

  for (const r of remote) {
    if (seen.has(r.sync_id)) continue;
    const del = deletedAt.get(r.sync_id);
    if (r.deleted) continue; // محذوف فوق ومو موجود عندنا: تمام
    if (del && t(del.deletedAt) >= t(r.updated_at)) plan.pushDeletes.push({ kind: r.kind, syncId: r.sync_id, at: del.deletedAt });
    else plan.pull.push(r);
  }

  // حذف محلي لسجلات ما وصلت السحابة أصلاً: ما نحتاج نرفع شي
  // الترتيب: الضمانات قبل المطالبات والصور (عشان الربط)
  const order = { warranty: 0, claim: 1, image: 2 };
  plan.pull.sort((a, b) => order[a.kind] - order[b.kind]);
  plan.push.sort((a, b) => order[a.kind] - order[b.kind]);
  return plan;
}

export const isEmptyPlan = (p) => !p.push.length && !p.pushDeletes.length && !p.pull.length && !p.pullDeletes.length;
