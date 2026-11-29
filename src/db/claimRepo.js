import { db, uuid } from './db.js';
import { normalizeClaim } from '../lib/claims.js';

const now = () => new Date().toISOString();

export const listClaims = () => db.claims.toArray();
export const listClaimsFor = (warrantyId) => db.claims.where('warrantyId').equals(Number(warrantyId)).toArray();
export const getClaim = (id) => db.claims.get(Number(id));

/**
 * يحفظ المطالبة. markWarrantyUsed (true/false/undefined) يغيّر حالة الضمان "تم استخدامه في مطالبة"
 * في نفس المعاملة.
 */
export async function saveClaim(input, { markWarrantyUsed, images = { added: [], removedIds: [] } } = {}) {
  const data = normalizeClaim(input);
  return db.transaction('rw', db.claims, db.warranties, db.images, db.deletions, async () => {
    let id = data.id;
    let syncId;
    if (id) {
      const existing = await db.claims.get(id);
      syncId = existing.syncId;
      await db.claims.put({ ...existing, ...data, updatedAt: now() });
    } else {
      syncId = uuid();
      id = await db.claims.add({ ...data, syncId, createdAt: now(), updatedAt: now() });
    }
    // صور المطالبة: في جدول الصور بنوع "claim" ومربوطة بالمطالبة بالـ syncId (يشتغل في النسخة الاحتياطية)
    for (const img of images.added ?? []) {
      await db.images.add({ warrantyId: data.warrantyId, kind: 'claim', claimSyncId: syncId, blob: img.blob, syncId: uuid(), createdAt: now() });
    }
    for (const imgId of images.removedIds ?? []) {
      const img = await db.images.get(imgId);
      if (img) {
        await db.images.delete(imgId);
        await db.deletions.add({ table: 'images', syncId: img.syncId, deletedAt: now() });
      }
    }
    if (typeof markWarrantyUsed === 'boolean') {
      const w = await db.warranties.get(data.warrantyId);
      if (w && Boolean(w.claimed) !== markWarrantyUsed) await db.warranties.put({ ...w, claimed: markWarrantyUsed, updatedAt: now() });
    }
    return id;
  });
}

export async function deleteClaim(id) {
  return db.transaction('rw', db.claims, db.images, db.deletions, async () => {
    const c = await db.claims.get(Number(id));
    if (!c) return;
    const imgs = await db.images.where('warrantyId').equals(c.warrantyId).filter((i) => i.claimSyncId === c.syncId).toArray();
    await db.images.bulkDelete(imgs.map((i) => i.id));
    await db.claims.delete(c.id);
    await db.deletions.add({ table: 'claims', syncId: c.syncId, deletedAt: now() });
  });
}

export const getClaimImages = (claim) =>
  claim ? db.images.where('warrantyId').equals(claim.warrantyId).filter((i) => i.claimSyncId === claim.syncId).toArray() : Promise.resolve([]);
