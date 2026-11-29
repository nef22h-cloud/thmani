import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reconcileFamily, imagePath } from './familySync.js';

const ME = 'me', SIS = 'sis', H = 'h1';

test('العائلة: مسار الصور', () => {
  assert.equal(imagePath('i1', H, ME), 'household/h1/i1');
  assert.equal(imagePath('i1', null, ME), 'me/i1');
});

test('العائلة: طلعت من العائلة ← ضماناتي ترجع خاصة، وضمانات غيري تنحذف من جهازي', () => {
  const r = reconcileFamily({
    uid: ME,
    householdId: null,
    warranties: [
      { id: 1, syncId: 'w1', householdId: H }, // مشترك مني
      { id: 2, syncId: 'w2', householdId: H, ownerId: SIS }, // مشترك من أختي
      { id: 3, syncId: 'w3' }, // خاص
    ],
  });
  assert.deepEqual(r.clearWarranties, [1]);
  assert.deepEqual(r.deleteWarranties, [2]);
  assert.deepEqual([...r.owners.keys()], [1, 3]);
  assert.deepEqual(r.owners.get(1), { owner: ME, household: null });
});

test('العائلة: ضمان من عضو ثاني اختفى من السحابة (ألغى المشاركة) ← ينحذف من جهازي', () => {
  const r = reconcileFamily({
    uid: ME,
    householdId: H,
    warranties: [{ id: 2, syncId: 'w2', householdId: H, ownerId: SIS }, { id: 4, syncId: 'w4', householdId: H, ownerId: SIS }],
    remote: [{ sync_id: 'w4', user_id: SIS, household_id: H }],
  });
  assert.deepEqual(r.deleteWarranties, [2]);
  assert.deepEqual(r.owners.get(4), { owner: SIS, household: H });
});

test('العائلة: مطالبات وصور ما تطابق ضمانها ← تنعاد رفعها (بمالك الضمان ومساره)', () => {
  const r = reconcileFamily({
    uid: ME,
    householdId: H,
    warranties: [{ id: 1, syncId: 'w1', householdId: H }],
    claims: [{ syncId: 'c1', warrantyId: 1 }, { syncId: 'c2', warrantyId: 1 }],
    images: [{ syncId: 'i1', warrantyId: 1 }, { syncId: 'i2', warrantyId: 1 }],
    remote: [
      { sync_id: 'c1', user_id: ME, household_id: null }, // كانت خاصة، الحين الضمان صار مشترك
      { sync_id: 'c2', user_id: ME, household_id: H }, // مطابقة
      { sync_id: 'i1', user_id: ME, household_id: H, data: { path: 'me/i1' } }, // العائلة صح بس المسار قديم
      { sync_id: 'i2', user_id: ME, household_id: H, data: { path: 'household/h1/i2' } }, // مطابقة
    ],
  });
  assert.deepEqual(r.drift.map((d) => d.rec.syncId), ['c1', 'i1']);
  assert.equal(r.drift[1].oldPath, 'me/i1');
});
