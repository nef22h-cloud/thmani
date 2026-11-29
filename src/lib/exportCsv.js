// تصدير الضمانات كجدول (CSV بترميز UTF-8 مع BOM عشان Excel وNumbers يفتحونه بالعربي صح)

import { categoryById, STATUS_LABELS } from './constants.js';
import { durationLabel } from './dates.js';
import { daysUntil, getStatus } from './warranty.js';

const COLUMNS = [
  ['المنتج', (w) => w.productName],
  ['التصنيف', (w) => categoryById(w.category).label],
  ['الحالة', (w, o) => STATUS_LABELS[getStatus(w, o)]],
  ['المتجر', (w) => w.storeName],
  ['الفرع', (w) => w.storeBranch],
  ['رقم التواصل', (w) => w.storePhone],
  ['تاريخ الشراء', (w) => w.purchaseDate],
  ['السعر (ر.س)', (w) => w.price],
  ['مدة الضمان', (w) => durationLabel(w.warrantyMonths)],
  ['ينتهي الضمان', (w) => w.expiryDate],
  ['الأيام المتبقية', (w, o) => daysUntil(w.expiryDate, o.now)],
  ['آخر يوم للاسترجاع', (w) => w.returnDeadline],
  ['ضمانات القطع', (w) => (w.extras ?? []).map((e) => `${e.name}: ${durationLabel(e.months)} حتى ${e.expiryDate}`).join(' | ')],
  ['الرقم التسلسلي', (w) => w.serialNumber],
  ['الباركود', (w) => w.barcode],
  ['الرقم الضريبي للمتجر', (w) => w.vatNumber],
  ['عدد المطالبات', (w, o) => o.claimCount?.get(w.id) ?? 0],
  ['ملاحظات', (w) => w.notes],
];

function cell(v) {
  if (v == null) return '';
  const s = String(v);
  // نحمي من صيغ Excel (=، +، -، @) ومن الفواصل والأسطر
  const safe = /^[=+\-@]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** claims: لحساب عدد المطالبات لكل ضمان */
export function warrantiesToCsv(warranties, { claims = [], expiringThresholdDays = 30, now } = {}) {
  const claimCount = new Map();
  for (const c of claims) claimCount.set(c.warrantyId, (claimCount.get(c.warrantyId) ?? 0) + 1);
  const opts = { expiringThresholdDays, now, claimCount };
  const rows = [COLUMNS.map(([h]) => h), ...warranties.map((w) => COLUMNS.map(([, f]) => f(w, opts)))];
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
