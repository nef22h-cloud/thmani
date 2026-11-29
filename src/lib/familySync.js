// قواعد مشاركة العائلة في المزامنة (صافية، بدون شبكة).
//
// - كل ضمان له مالك (ownerId = من أضافه) وعائلة اختيارية (householdId = مشترك).
// - المطالبات والصور تتبع ضمانها: نفس العائلة، ونفس المالك (عشان أي عضو يقدر يعدّلها، والمالك يقدر يلغي المشاركة).
// - صور الضمان المشترك في مجلد العائلة، والخاص في مجلد المالك.

export const imagePath = (syncId, household, owner) => (household ? `household/${household}/${syncId}` : `${owner}/${syncId}`);

/**
 * يرتّب البيانات المحلية حسب العضوية الحالية قبل المزامنة.
 * householdId: عائلة المستخدم الحالية (أو null)
 * يرجع:
 *  deleteWarranties: ضمانات أعضاء ثانيين ما عاد نقدر نشوفها (طلعنا من العائلة أو ألغوا المشاركة) ← نحذفها من الجهاز
 *  clearWarranties:  ضماناتنا اللي كانت في عائلة طلعنا منها ← ترجع خاصة
 *  owners: Map(warrantyLocalId → { owner, household })
 *  drift: مطالبات/صور سطرها في السحابة ما يطابق ضمانها (عائلة/مالك/مسار) ← نعيد رفعها
 */
export function reconcileFamily({ warranties, claims = [], images = [], remote = [], uid, householdId = null }) {
  const remoteBy = new Map(remote.map((r) => [r.sync_id, r]));
  const deleteWarranties = [];
  const clearWarranties = [];
  const owners = new Map();

  for (const w of warranties) {
    const owner = w.ownerId ?? uid;
    let household = w.householdId ?? null;
    if (household && household !== householdId) {
      if (owner === uid) {
        clearWarranties.push(w.id);
        household = null;
      } else {
        deleteWarranties.push(w.id);
        continue;
      }
    } else if (household && owner !== uid && !remoteBy.has(w.syncId)) {
      deleteWarranties.push(w.id);
      continue;
    }
    owners.set(w.id, { owner, household });
  }

  const drift = [];
  for (const [kind, list] of [['claim', claims], ['image', images]]) {
    for (const rec of list) {
      const w = owners.get(rec.warrantyId);
      if (!w) continue;
      const r = remoteBy.get(rec.syncId);
      if (!r || r.deleted) continue; // الجديد يرتفع بالخطة العادية
      const wantPath = kind === 'image' ? imagePath(rec.syncId, w.household, w.owner) : null;
      const havePath = kind === 'image' ? r.data?.path ?? `${r.user_id}/${rec.syncId}` : null;
      if ((r.household_id ?? null) !== w.household || (r.user_id && r.user_id !== w.owner) || wantPath !== havePath) {
        drift.push({ kind, rec, oldPath: havePath });
      }
    }
  }
  return { deleteWarranties, clearWarranties, owners, drift };
}
