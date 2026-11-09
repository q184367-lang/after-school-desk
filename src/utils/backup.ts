export function createBackup(storage: Pick<Storage, 'getItem'> = localStorage) {
  const read = (key: string, fallback: unknown) => {
    const raw = storage.getItem(key)
    return raw === null ? fallback : JSON.parse(raw)
  }
  return {
    format: 'xiaofu-ai-backup', version: 1, exportedAt: new Date().toISOString(),
    records: read('xiaofu-ai-feedback-records', []),
    students: read('xiaofu-ai-student-profiles', []),
    draft: read('xiaofu-ai-daily-draft', null),
    preferences: read('xiaofu-ai-feedback-preferences', null),
  }
}

export function exportBackup() {
  const backup = createBackup()
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `小辅AI备份-${new Date().toISOString().slice(0, 10)}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
