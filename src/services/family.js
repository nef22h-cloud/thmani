// العائلة: إنشاء، انضمام بكود، أعضاء، مغادرة. (الصلاحيات كلها في قاعدة البيانات: supabase/family.sql)

import { updateSettings } from '../db/settingsRepo.js';
import { getCloud, getSession } from './cloud.js';

const MESSAGES = {
  already_in_household: 'أنت عضو في عائلة. اطلع منها أول.',
  invalid_code: 'الكود غلط. تأكد منه واكتبه مرة ثانية.',
  household_full: 'العائلة وصلت الحد الأقصى (20 عضو).',
  not_owner: 'هذا الإجراء لصاحب العائلة بس.',
  not_allowed: 'ما تقدر تسوي هذا.',
};
const friendly = (error) => {
  const key = Object.keys(MESSAGES).find((k) => String(error?.message ?? '').includes(k));
  return new Error(key ? MESSAGES[key] : navigator.onLine ? 'صار خطأ. حاول مرة ثانية.' : 'ما فيه إنترنت.');
};

/** عائلة المستخدم الحالية: { id, name, ownerId, isOwner, inviteCode, members: [{ userId, name, role, isMe }] } أو null */
export async function getFamily() {
  const session = await getSession();
  if (!session) return null;
  const sb = await getCloud();
  const uid = session.user.id;
  const { data: mine, error } = await sb.from('household_members').select('household_id').eq('user_id', uid).maybeSingle();
  if (error) throw error;
  if (!mine) {
    await updateSettings({ family: null });
    return null;
  }
  const [{ data: h, error: e1 }, { data: members, error: e2 }] = await Promise.all([
    sb.from('households').select('*').eq('id', mine.household_id).single(),
    sb.from('household_members').select('user_id,display_name,role,joined_at').eq('household_id', mine.household_id).order('joined_at'),
  ]);
  if (e1 || e2) throw e1 || e2;
  const family = {
    id: h.id,
    name: h.name,
    ownerId: h.owner_id,
    isOwner: h.owner_id === uid,
    inviteCode: h.invite_code,
    members: members.map((m) => ({ userId: m.user_id, name: shortName(m.display_name), role: m.role, isMe: m.user_id === uid })),
  };
  // نخزّن نسخة للعرض بدون نت (النموذج يحتاج يعرف إذا فيه عائلة)
  await updateSettings({ family: { id: family.id, name: family.name, meId: uid, members: family.members.map((m) => ({ userId: m.userId, name: m.name })) } });
  return family;
}

/** "nef22h@gmail.com" ← "nef22h" */
export const shortName = (email) => (email ? String(email).split('@')[0] : 'عضو');

async function rpc(name, args) {
  const sb = await getCloud();
  const { data, error } = await sb.rpc(name, args);
  if (error) throw friendly(error);
  return data;
}

export async function createFamily(name) {
  await rpc('create_household', { p_name: name });
  return getFamily();
}

export async function joinFamily(code) {
  await rpc('join_household', { p_code: code });
  const family = await getFamily();
  await runSync();
  return family;
}

export async function regenerateInviteCode() {
  await rpc('regenerate_invite_code');
  return getFamily();
}

export async function removeMember(userId) {
  await rpc('remove_household_member', { p_user: userId });
  return getFamily();
}

/** المغادرة: ضماناتي المشتركة ترجع خاصة، وضمانات العائلة تنشال من جهازي (المزامنة تتكفل) */
export async function leaveFamily() {
  await rpc('leave_household');
  await updateSettings({ family: null });
  await runSync();
}

async function runSync() {
  const { syncNow } = await import('./sync.js');
  await syncNow().catch(() => {});
}

/** هل الضمان لعضو ثاني؟ وش اسمه؟ (null لو حقي) */
export function ownerName(warranty, family) {
  if (!warranty.ownerId || warranty.ownerId === family?.meId) return null;
  return family?.members?.find((m) => m.userId === warranty.ownerId)?.name ?? 'عضو في العائلة';
}

