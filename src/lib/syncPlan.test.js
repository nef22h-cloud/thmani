import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSync, toRemote, isEmptyPlan } from './syncPlan.js';

const W = (syncId, updatedAt, extra = {}) => ({ id: Math.random(), syncId, productName: syncId, updatedAt, ...extra });
const R = (kind, sync_id, updated_at, deleted = false, data = {}) => ({ kind, sync_id, updated_at, deleted, data });

test('المزامنة: جديد محلي يرتفع، جديد فوق ينزل، الأحدث يفوز', () => {
  const local = { warranties: [W('a', '2026-11-01T00:00:00Z'), W('b', '2026-11-05T00:00:00Z'), W('c', '2026-11-01T00:00:00Z')], claims: [], images: [], deletions: [] };
  const remote = [R('warranty', 'b', '2026-11-02T00:00:00Z'), R('warranty', 'c', '2026-11-09T00:00:00Z'), R('warranty', 'd', '2026-11-03T00:00:00Z')];
  const p = planSync(local, remote);
  assert.deepEqual(p.push.map((x) => x.rec.syncId), ['a', 'b']);
  assert.deepEqual(p.pull.map((x) => x.sync_id), ['c', 'd']);
  assert.equal(p.pushDeletes.length + p.pullDeletes.length, 0);
});

test('المزامنة: الحذف في الاتجاهين', () => {
  const local = {
    warranties: [W('x', '2026-11-01T00:00:00Z'), W('y', '2026-11-10T00:00:00Z')],
    claims: [],
    images: [],
    deletions: [{ table: 'warranties', syncId: 'z', deletedAt: '2026-11-08T00:00:00Z' }, { table: 'warranties', syncId: 'q', deletedAt: '2026-11-01T00:00:00Z' }],
  };
  const remote = [
    R('warranty', 'x', '2026-11-05T00:00:00Z', true), // انحذف من جهاز ثاني بعد آخر تعديل هنا ← نحذفه
    R('warranty', 'y', '2026-11-05T00:00:00Z', true), // انحذف، بس عدّلناه بعدها ← نرفعه
    R('warranty', 'z', '2026-11-02T00:00:00Z'), // حذفناه هنا بعد آخر تعديل فوق ← نرفع الحذف
    R('warranty', 'q', '2026-11-04T00:00:00Z'), // عدّلوه فوق بعد ما حذفناه ← ننزله
  ];
  const p = planSync(local, remote);
  assert.deepEqual(p.pullDeletes, [{ kind: 'warranty', syncId: 'x' }]);
  assert.deepEqual(p.push.map((x) => x.rec.syncId), ['y']);
  assert.deepEqual(p.pushDeletes.map((x) => x.syncId), ['z']);
  assert.deepEqual(p.pull.map((x) => x.sync_id), ['q']);
});

test('المزامنة: الصور ما تتعدّل، والترتيب ضمانات قبل مطالبات وصور، ولا شي لو متطابقة', () => {
  const img = { id: 1, syncId: 'i1', createdAt: '2026-11-01T00:00:00Z', kind: 'invoice', blob: { type: 'image/jpeg' } };
  const p = planSync({ warranties: [], claims: [], images: [img], deletions: [] }, [R('image', 'i2', '2026-11-01T00:00:00Z'), R('claim', 'c1', '2026-11-01T00:00:00Z'), R('warranty', 'w1', '2026-11-01T00:00:00Z')]);
  assert.deepEqual(p.pull.map((r) => r.kind), ['warranty', 'claim', 'image']);
  assert.deepEqual(p.push.map((x) => x.rec.syncId), ['i1']);
  const same = planSync({ warranties: [W('a', '2026-11-01T00:00:00Z')], claims: [], images: [], deletions: [] }, [R('warranty', 'a', '2026-11-01T00:00:00Z')]);
  assert.equal(isEmptyPlan(same), true);
});

test('المزامنة: تحويل السجلات (بدون ids محلية، والربط بالـ syncId)', () => {
  const c = toRemote('claim', { id: 4, warrantyId: 9, syncId: 'c', issue: 'x', updatedAt: 'T' }, { warrantySyncId: 'w' });
  assert.deepEqual(c, { kind: 'claim', sync_id: 'c', data: { syncId: 'c', issue: 'x', updatedAt: 'T', warrantySyncId: 'w' }, deleted: false, updated_at: 'T', household_id: null });
  const w = toRemote('warranty', { id: 1, syncId: 'w', ownerId: 'o', householdId: 'h', productName: 'x', updatedAt: 'T' }, { householdId: 'h' });
  assert.deepEqual(w.data, { syncId: 'w', productName: 'x', updatedAt: 'T' });
  assert.equal(w.household_id, 'h');
  const i = toRemote('image', { id: 1, warrantyId: 9, syncId: 'i', kind: 'claim', claimSyncId: 'c', blob: { type: 'image/png' }, createdAt: 'C' }, { warrantySyncId: 'w' });
  assert.deepEqual(i.data, { kind: 'claim', claimSyncId: 'c', warrantySyncId: 'w', type: 'image/png', createdAt: 'C' });
});
