// بيانات الجهاز ولمين هي: الضمانات المحلية تخص حساب واحد (أو "ضيف" قبل تسجيل الدخول).

import { db } from '../db/db.js';
import { loadSettings, updateSettings } from '../db/settingsRepo.js';

/** معرّف الحساب اللي بيانات الجهاز له (null = ضيف/غير معروف) */
export async function localOwner() {
  return (await loadSettings()).sync?.uid ?? null;
}

export const localCount = () => db.warranties.count();

/** مسح ضمانات الجهاز (بعد الخروج أو قبل دخول حساب ثاني). الإعدادات العامة (الثيم، القفل…) تبقى */
export async function wipeLocalData() {
  await db.transaction('rw', db.warranties, db.claims, db.images, db.deletions, db.sentReminders, async () => {
    await Promise.all([db.warranties.clear(), db.claims.clear(), db.images.clear(), db.deletions.clear(), db.sentReminders.clear()]);
  });
  await updateSettings({ sync: null, family: null, serverPush: null, lastBackupAt: null });
}
