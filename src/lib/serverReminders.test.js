// اختبار منطق دالة السيرفر (supabase/functions/reminders) بدون Deno: نحمّل الملف بدون سطور الاستيراد
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dueReminders as appDue } from './reminders.js';
import { parseDate } from './dates.js';

const src = readFileSync(new URL('../../supabase/functions/reminders/index.ts', import.meta.url), 'utf8').replace(/^import .*$/gm, '');
const fn = await import(`data:text/javascript;base64,${Buffer.from(src).toString('base64')}`);

test('السيرفر: نفس تنبيهات التطبيق (الضمان، الاسترجاع، القطع) بدون تكرار', () => {
  const w = { syncId: 's1', id: 1, productName: 'مكيف', storeName: 'المتجر', expiryDate: '2026-12-03', returnDeadline: '2026-11-30', extras: [{ id: 'e1', name: 'الكمبروسر', expiryDate: '2026-12-26' }] };
  const settings = { warrantyReminderDays: [30, 7, 1], returnReminderDays: [1] };
  const due = fn.dueReminders([w], settings, new Set(), '2026-11-29');
  assert.deepEqual(due.map((d) => d.title), ['ضمان مكيف ينتهي بعد 4 أيام', 'مدة استرجاع مكيف قربت تخلص', 'ضمان الكمبروسر في مكيف ينتهي بعد 27 يوم']);
  // نفس النصوص اللي يطلعها التطبيق
  const app = appDue([w], settings, [], parseDate('2026-11-29'));
  assert.deepEqual(due.map((d) => d.body), app.map((d) => d.body));
  // اللي انرسل ما يتكرر
  const sent = new Set(due.flatMap((d) => d.coveredKeys));
  assert.equal(fn.dueReminders([w], settings, sent, '2026-11-29').length, 0);
  // المستخدم في مطالبة = بدون تنبيهات
  assert.equal(fn.dueReminders([{ ...w, claimed: true }], settings, new Set(), '2026-11-29').length, 0);
});

test('السيرفر: التاريخ بتوقيت السعودية', () => {
  assert.equal(fn.todayIn('Asia/Riyadh', new Date('2026-11-29T22:30:00Z')), '2026-11-30');
  assert.equal(fn.todayIn('Asia/Riyadh', new Date('2026-11-29T20:00:00Z')), '2026-11-29');
});
