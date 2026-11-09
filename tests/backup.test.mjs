import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBackup } from '../src/utils/backup.ts'
test('backup exports every stored record and draft without the normal 40 record truncation', () => {
  const records = Array.from({ length: 45 }, (_, i) => ({ id: String(i) }))
  const values = { 'xiaofu-ai-feedback-records': JSON.stringify(records), 'xiaofu-ai-daily-draft': JSON.stringify({ name: '虚拟学生' }) }
  const backup = createBackup({ getItem: key => values[key] ?? null })
  assert.equal(backup.format, 'xiaofu-ai-backup')
  assert.equal(backup.records.length, 45)
  assert.equal(backup.draft.name, '虚拟学生')
})
