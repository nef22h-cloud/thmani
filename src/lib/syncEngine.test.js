// اختبار محرّك المزامنة كامل (مع مشاركة العائلة) ضد Supabase وهمي يطبّق نفس صلاحيات قاعدة البيانات.
import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { db } from '../db/db.js';
import { saveWarranty } from '../db/warrantyRepo.js';
import { saveClaim } from '../db/claimRepo.js';
import { syncWith } from '../services/sync.js';

// ===== Supabase وهمي: records + household_members + التخزين، بصلاحيات مثل family.sql =====
function makeServer() {
  const records = new Map();
  const members = new Map(); // user → household
  const files = new Map();
  const client = (uid) => {
    const hh = () => members.get(uid) ?? null;
    const visible = (row) => row.user_id === uid || (row.household_id != null && row.household_id === hh());
    const pathOk = (p) => p.startsWith(`${uid}/`) || (hh() && p.startsWith(`household/${hh()}/`));
    const result = (data, error = null) => Promise.resolve({ data, error });
    return {
      from(table) {
        if (table === 'household_members') {
          return { select: () => ({ eq: (_c, v) => ({ maybeSingle: () => result(members.has(v) ? { household_id: members.get(v) } : null) }) }) };
        }
        return {
          select: () => ({ range: (a, b) => result([...records.values()].filter(visible).slice(a, b + 1).map((r) => structuredClone(r))) }),
          upsert(rows) {
            for (const row of rows) {
              const existing = records.get(row.sync_id);
              if (existing && !visible(existing)) return result(null, { message: 'rls: existing row not visible' });
              if (!(row.user_id === uid || (row.household_id != null && row.household_id === hh()))) return result(null, { message: 'rls: insert check failed' });
              records.set(row.sync_id, structuredClone(row));
            }
            return result(null);
          },
        };
      },
      storage: {
        from: () => ({
          upload: (p, blob) => (pathOk(p) ? (files.set(p, blob), result({ path: p })) : result(null, { message: 'storage rls' })),
          remove: (ps) => {
            for (const p of ps) if (pathOk(p)) files.delete(p);
            return result(null);
          },
          download: (p) => (pathOk(p) && files.has(p) ? result(files.get(p)) : result(null, { message: 'not found' })),
        }),
      },
    };
  };
  return { records, members, files, client };
}

// ===== "أجهزة": نحفظ قاعدة البيانات المحلية ونرجّعها =====
const TABLES = ['warranties', 'claims', 'images', 'deletions', 'settings'];
async function snapshot() {
  return Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await db[t].toArray()])));
}
async function useDevice(snap) {
  await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
    for (const t of TABLES) {
      await db[t].clear();
      if (snap?.[t]?.length) await db[t].bulkPut(snap[t]);
    }
  });
}
const img = { type: 'image/jpeg', size: 1 }; // fake-indexeddb ما يدعم Blob حقيقي، والمزامنة تحتاج type بس
const base = { purchaseDate: '2026-01-10', warrantyValue: 2, warrantyUnit: 'years', returnDays: 7, category: 'appliances' };
const byName = async (name) => (await db.warranties.toArray()).find((w) => w.productName === name);

test('العائلة: مشاركة، تعديل من عضو، إلغاء المشاركة، والمغادرة', async () => {
  const S = makeServer();
  const A = 'user-a', B = 'user-b', C = 'user-c', H = 'house-1';
  S.members.set(A, H);
  S.members.set(B, H);

  // جهاز A: ضمان مشترك (بصورة ومطالبة) + ضمان خاص
  await useDevice(null);
  const w1 = await saveWarranty({ ...base, productName: 'ثلاجة البيت', householdId: H }, { added: [{ kind: 'invoice', blob: img }] });
  await saveWarranty({ ...base, productName: 'جوال A الخاص' });
  await saveClaim({ warrantyId: w1, date: '2026-05-01', issue: 'ما تبرد', status: 'open' });
  await syncWith(S.client(A), A);
  const rows = [...S.records.values()];
  const shared = rows.filter((r) => r.household_id === H);
  assert.equal(shared.length, 3, 'الضمان + الصورة + المطالبة مشتركة');
  assert.ok(shared.every((r) => r.user_id === A));
  assert.equal(rows.find((r) => r.data.productName === 'جوال A الخاص').household_id, null);
  const imgRow = shared.find((r) => r.kind === 'image');
  assert.equal(imgRow.data.path, `household/${H}/${imgRow.sync_id}`);
  assert.ok(S.files.has(imgRow.data.path));
  const devA = await snapshot();

  // جهاز B (عضو): يشوف المشترك بس، ويعدّل ويضيف مطالبة
  await useDevice(null);
  await syncWith(S.client(B), B);
  let wB = await byName('ثلاجة البيت');
  assert.ok(wB, 'B يشوف الضمان المشترك');
  assert.equal(await byName('جوال A الخاص'), undefined, 'B ما يشوف الخاص');
  assert.equal(wB.ownerId, A);
  assert.equal(wB.householdId, H);
  assert.equal(await db.images.count(), 1, 'وصلته الصورة');
  assert.equal(await db.claims.count(), 1);
  await saveWarranty({ ...wB, productName: 'ثلاجة البيت (المطبخ)', warrantyValue: 2, warrantyUnit: 'years' });
  await saveClaim({ warrantyId: wB.id, date: '2026-06-01', issue: 'صوت عالي', status: 'open' });
  await syncWith(S.client(B), B);
  const edited = [...S.records.values()].find((r) => r.sync_id === wB.syncId);
  assert.equal(edited.data.productName, 'ثلاجة البيت (المطبخ)');
  assert.equal(edited.user_id, A, 'المالك يبقى A');
  const claimByB = [...S.records.values()].find((r) => r.data.issue === 'صوت عالي');
  assert.equal(claimByB.user_id, A, 'المطالبة تتبع مالك الضمان');
  assert.equal(claimByB.household_id, H);
  const devB = await snapshot();

  // جهاز C (مو في العائلة): ما يشوف شي
  await useDevice(null);
  await syncWith(S.client(C), C);
  assert.equal(await db.warranties.count(), 0);

  // A يشوف تعديل B، وبعدين يلغي المشاركة
  await useDevice(devA);
  await syncWith(S.client(A), A);
  let wA = await byName('ثلاجة البيت (المطبخ)');
  assert.ok(wA);
  assert.equal(await db.claims.count(), 2);
  await saveWarranty({ ...wA, householdId: null, warrantyValue: 2, warrantyUnit: 'years' });
  await syncWith(S.client(A), A);
  const after = [...S.records.values()].filter((r) => r.sync_id === wA.syncId || r.data.warrantySyncId === wA.syncId);
  assert.ok(after.length >= 4 && after.every((r) => r.household_id === null), 'الضمان ومطالباته وصوره صارت خاصة');
  const imgAfter = [...S.records.values()].find((r) => r.kind === 'image');
  assert.equal(imgAfter.data.path, `${A}/${imgAfter.sync_id}`, 'الصورة رجعت لمجلد A');
  assert.ok(S.files.has(imgAfter.data.path) && !S.files.has(`household/${H}/${imgAfter.sync_id}`));
  const devA2 = await snapshot();

  // B عنده نسخة قديمة: بعد المزامنة تنشال من جهازه
  await useDevice(devB);
  await syncWith(S.client(B), B);
  assert.equal(await db.warranties.count(), 0, 'انشال الضمان من B بعد إلغاء المشاركة');
  assert.equal(await db.claims.count(), 0);

  // B يشارك ضمانه (بصورة)، وA يشوفه
  await saveWarranty({ ...base, productName: 'مكيف B', householdId: H }, { added: [{ kind: 'product', blob: img }] });
  await syncWith(S.client(B), B);
  const devB2 = await snapshot();
  await useDevice(devA2);
  await syncWith(S.client(A), A);
  assert.ok(await byName('مكيف B'), 'A يشوف ضمان B المشترك');
  const devA3 = await snapshot();

  // B يطلع من العائلة (مثل leave_household: ضمانات B المشتركة ترجع خاصة له في السحابة)
  S.members.delete(B);
  for (const r of S.records.values()) if (r.user_id === B && r.household_id === H) r.household_id = null;

  // جهاز B: ضمانه يبقى عنده كخاص، والصورة ترجع لمجلده
  await useDevice(devB2);
  await syncWith(S.client(B), B);
  const mine = await byName('مكيف B');
  assert.ok(mine && !mine.householdId, 'ضمان B صار خاص عنده');
  const bImg = [...S.records.values()].find((r) => r.kind === 'image' && r.user_id === B);
  assert.equal(bImg.data.path, `${B}/${bImg.sync_id}`, 'صورة B رجعت لمجلده');
  assert.ok(S.files.has(bImg.data.path));

  // جهاز A: ضمان B انشال
  await useDevice(devA3);
  await syncWith(S.client(A), A);
  assert.equal(await byName('مكيف B'), undefined, 'ضمان B انشال من A بعد ما طلع');
  assert.ok(await byName('ثلاجة البيت (المطبخ)'), 'ضمان A الخاص باقي');
});

test('الحسابات: كل حساب ضماناته، وما تنخلط بين حسابين على نفس الجهاز', async () => {
  const S = makeServer();
  const A = 'acc-a', B = 'acc-b';
  const { updateSettings, loadSettings } = await import('../db/settingsRepo.js');

  // A يضيف ويزامن
  await useDevice(null);
  await saveWarranty({ ...base, productName: 'ضمان A' });
  await syncWith(S.client(A), A);
  assert.equal((await loadSettings()).sync.uid, A, 'الجهاز يعرف إن البيانات لـ A');

  // A أضاف ضمان ثاني وما لحق يزامن (بدون نت مثلاً)
  await saveWarranty({ ...base, productName: 'ضمان A ما ارتفع' });

  // نفس الجهاز يدخل B (بدون ما يمسح): بيانات A تنشال قبل المزامنة وما ترتفع لـ B
  await syncWith(S.client(B), B);
  assert.ok(![...S.records.values()].some((r) => r.data.productName === 'ضمان A ما ارتفع'), 'ضمان A اللي ما ارتفع ما راح لحساب B');
  assert.equal(await byName('ضمان A'), undefined, 'ضمان A انشال من الجهاز');
  assert.ok([...S.records.values()].every((r) => r.user_id === A), 'ما انرفع شي باسم B');
  await saveWarranty({ ...base, productName: 'ضمان B' });
  await syncWith(S.client(B), B);

  // A يرجع: يشوف ضمانه بس
  await syncWith(S.client(A), A);
  assert.ok(await byName('ضمان A'));
  assert.equal(await byName('ضمان B'), undefined);

  // ضمانات ضيف تنتظر قرار المستخدم: المزامنة ما تلمسها
  await useDevice(null);
  await saveWarranty({ ...base, productName: 'ضمان ضيف' });
  await updateSettings({ sync: { guestPending: true } });
  const r = await syncWith(S.client(B), B);
  assert.equal(r.skipped, true);
  assert.ok(![...S.records.values()].some((x) => x.data.productName === 'ضمان ضيف'), 'ما انرفع قبل القرار');
});

test('الحسابات: جهاز انخلطت فيه بيانات حساب ثاني (من نسخة قديمة) ← تنشال بدل ما توقف المزامنة', async () => {
  const S = makeServer();
  const A = 'old-a', B = 'old-b';
  const { updateSettings } = await import('../db/settingsRepo.js');
  await useDevice(null);
  await saveWarranty({ ...base, productName: 'ضمان A القديم' }, { added: [{ kind: 'invoice', blob: img }] });
  await syncWith(S.client(A), A);
  // نسخة قديمة: ما كانت تسجّل صاحب البيانات، ودخل B على نفس البيانات
  await updateSettings({ sync: null });
  await saveWarranty({ ...base, productName: 'ضمان B الجديد' });
  const r = await syncWith(S.client(B), B);
  assert.ok(r.removedForeign >= 1, 'اكتشف سجلات A');
  assert.equal(await byName('ضمان A القديم'), undefined, 'ضمان A انشال من جهاز B');
  assert.ok(await byName('ضمان B الجديد'), 'ضمان B باقي');
  assert.ok([...S.records.values()].some((x) => x.user_id === B && x.data.productName === 'ضمان B الجديد'), 'ضمان B ارتفع');
  assert.equal([...S.records.values()].find((x) => x.data.productName === 'ضمان A القديم').user_id, A, 'ضمان A باقي لصاحبه');
});
