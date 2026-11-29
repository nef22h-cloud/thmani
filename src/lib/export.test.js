import { test } from 'node:test';
import assert from 'node:assert/strict';
import { warrantiesToCsv } from './exportCsv.js';
import { encryptBackupText, decryptBackup, isEncryptedBackup, WrongPasswordError } from './backupCrypto.js';
import { normalizeWarranty } from './warranty.js';
import { parseDate } from './dates.js';

test('CSV: عناوين عربية، BOM، وحماية الخانات', () => {
  const w = normalizeWarranty({ id: 1, productName: 'شاشة "سامسونج", 55', storeName: '=HYPERLINK("x")', purchaseDate: '2026-01-01', warrantyValue: 2, warrantyUnit: 'years', price: '2299', notes: 'سطر1\nسطر2', extras: [{ name: 'البانل', value: 5, unit: 'years' }] });
  const csv = warrantiesToCsv([w], { claims: [{ warrantyId: 1 }, { warrantyId: 1 }], now: parseDate('2026-11-26') });
  assert.ok(csv.startsWith('﻿المنتج,التصنيف,الحالة'));
  const row = csv.split('\r\n')[1];
  assert.match(row, /^"شاشة ""سامسونج"", 55",أخرى,ساري,"'=HYPERLINK\(""x""\)"/);
  assert.match(csv, /,2299,سنتين,2027-12-31,400,/);
  assert.match(csv, /البانل: 5 سنوات حتى 2030-12-31/);
  assert.match(csv, /,2,"سطر1\nسطر2"$/);
});

test('النسخة المشفّرة: تفك بكلمة السر الصحيحة بس', async () => {
  const text = JSON.stringify({ app: 'damani', version: 1, warranties: [{ productName: 'غسالة' }] });
  const out = await encryptBackupText(text, 'كلمة-سر-قوية');
  const obj = JSON.parse(out);
  assert.equal(isEncryptedBackup(obj), true);
  assert.ok(!out.includes('غسالة'));
  assert.equal(await decryptBackup(obj, 'كلمة-سر-قوية'), text);
  await assert.rejects(decryptBackup(obj, 'غلط'), WrongPasswordError);
});
