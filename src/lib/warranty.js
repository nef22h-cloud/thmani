// منطق الضمان: حساب تاريخ الانتهاء، المتبقي، الحالة، ولون شريط التقدم.
// دوال "صافية" بدون أي اعتماد على المتصفح عشان تكون سهلة الاختبار.

import { STATUS } from './constants.js';
import { addDays, addMonths, diffDays, parseDate, toISODate, today as getToday } from './dates.js';

/** مدة الضمان بالشهور من (قيمة + وحدة) */
export function warrantyMonths(value, unit) {
  const v = Number(value) || 0;
  return unit === 'years' ? v * 12 : v;
}

/** تاريخ انتهاء الضمان */
export function computeExpiryDate(purchaseDate, months) {
  const start = parseDate(purchaseDate);
  if (!start || !months) return null;
  // الضمان ينتهي في نهاية اليوم السابق لنفس التاريخ بعد المدة
  return toISODate(addDays(addMonths(start, months), -1));
}

/** تاريخ آخر يوم للاسترجاع/الاستبدال */
export function computeReturnDeadline(purchaseDate, returnDays) {
  const start = parseDate(purchaseDate);
  const days = Number(returnDays) || 0;
  if (!start || days <= 0) return null;
  return toISODate(addDays(start, days));
}

/** الأيام المتبقية حتى تاريخ معيّن (سالب = انتهى) */
export function daysUntil(dateStr, now = getToday()) {
  const d = parseDate(dateStr);
  return d ? diffDays(now, d) : null;
}

/** حالة الضمان */
export function getStatus(w, { expiringThresholdDays = 30, now = getToday() } = {}) {
  if (w.claimed) return STATUS.CLAIMED;
  const left = daysUntil(w.expiryDate, now);
  if (left === null || left < 0) return activeExtras(w, now).length ? STATUS.PARTIAL : STATUS.EXPIRED;
  if (left <= expiringThresholdDays) return STATUS.EXPIRING;
  return STATUS.ACTIVE;
}

/** الضمانات الإضافية (لقطع معيّنة) اللي ما انتهت */
export function activeExtras(w, now = getToday()) {
  return (w.extras ?? []).filter((e) => (daysUntil(e.expiryDate, now) ?? -1) >= 0);
}

/** نسبة المتبقي من الضمان (1 = جديد، 0 = انتهى) */
export function remainingRatio(w, now = getToday()) {
  const start = parseDate(w.purchaseDate);
  const end = parseDate(w.expiryDate);
  if (!start || !end) return 0;
  const total = diffDays(start, end);
  if (total <= 0) return 0;
  const left = diffDays(now, end);
  return Math.max(0, Math.min(1, left / total));
}

/** مستوى اللون: أخضر ثم أصفر ثم أحمر */
export function urgencyLevel(daysLeft, expiringThresholdDays = 30) {
  if (daysLeft === null || daysLeft <= 7) return 'red';
  if (daysLeft <= expiringThresholdDays) return 'yellow';
  return 'green';
}

/** يجهز بيانات الضمان قبل الحفظ (يحسب الحقول المشتقة) */
export function normalizeWarranty(input) {
  const months = warrantyMonths(input.warrantyValue, input.warrantyUnit);
  return {
    ...input,
    price: input.price === '' || input.price == null ? null : Number(input.price),
    warrantyValue: Number(input.warrantyValue) || 0,
    returnDays: Number(input.returnDays) || 0,
    warrantyMonths: months,
    expiryDate: computeExpiryDate(input.purchaseDate, months),
    returnDeadline: computeReturnDeadline(input.purchaseDate, input.returnDays),
    extras: normalizeExtras(input.extras, input.purchaseDate),
  };
}

/** ضمانات القطع: نشيل الفاضي ونحسب تاريخ انتهاء كل واحد */
export function normalizeExtras(extras, purchaseDate) {
  return (extras ?? [])
    .map((e) => {
      const name = String(e.name ?? '').trim();
      const value = Number(e.value) || 0;
      const unit = e.unit === 'months' ? 'months' : 'years';
      const months = warrantyMonths(value, unit);
      return { id: e.id || Math.random().toString(36).slice(2, 10), name, value, unit, months, expiryDate: computeExpiryDate(purchaseDate, months) };
    })
    .filter((e) => e.name && e.months > 0);
}

/** ترتيب حسب الأقرب انتهاءً: السارية أولاً، ثم المنتهية، ثم المستخدمة في مطالبة */
export function sortByExpiry(list, opts) {
  const rank = { expiring: 0, active: 0, partial: 0.5, expired: 1, claimed: 2 };
  return [...list].sort((a, b) => {
    const sa = getStatus(a, opts);
    const sb = getStatus(b, opts);
    if (rank[sa] !== rank[sb]) return rank[sa] - rank[sb];
    const exp = (w, s) => (s === 'partial' ? Math.min(...activeExtras(w).map((e) => daysUntil(e.expiryDate))) : daysUntil(w.expiryDate));
    const da = exp(a, sa) ?? Infinity;
    const db = exp(b, sb) ?? Infinity;
    // المنتهية: الأحدث انتهاءً أولاً
    return sa === 'expired' ? db - da : da - db;
  });
}

/** ملخص الشاشة الرئيسية */
export function summarize(list, opts) {
  let active = 0;
  let expiring = 0;
  let totalValue = 0;
  for (const w of list) {
    const s = getStatus(w, opts);
    if (s === STATUS.ACTIVE || s === STATUS.EXPIRING || s === STATUS.PARTIAL) {
      active++;
      totalValue += Number(w.price) || 0;
    }
    if (s === STATUS.EXPIRING) expiring++;
  }
  return { active, expiring, totalValue };
}
