import type { SetStateAction } from 'react'
import { exportBackup } from './utils/backup'
import { useEffect, useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { Toast } from './components/Toast'
import { emptyDailyRecord } from './data/demo'
import { HomePage } from './pages/HomePage'
import { InputPage } from './pages/InputPage'
import { ResultPage } from './pages/ResultPage'
import { generateParentFeedback } from './services/ai'
import type {
  FeedbackPreferences,
  ParentFeedbackResponse,
  SavedFeedbackRecord,
  StudentDailyRecord,
  StudentProfile,
} from './types/feedback'
import {
  clearDailyDraft,
  deleteFeedbackRecord,
  hasDraftContent,
  loadDailyDraft,
  loadFeedbackPreferences,
  loadFeedbackRecords,
  loadPreferredGrade,
  loadStudentProfiles,
  rememberStudent,
  saveDailyDraft,
  saveFeedbackRecord,
  saveFeedbackPreferences,
  savePreferredGrade,
  toDailyInput,
} from './utils/storage'
import type { ShareResult } from './utils/share'
import { validateDailyRecord } from './utils/validation'

type View = 'home' | 'input' | 'result'
type ToastState = { message: string; tone?: 'success' | 'warning' }

function createEmptyRecord(grade: StudentDailyRecord['grade'] = loadPreferredGrade()): StudentDailyRecord {
  return {
    ...emptyDailyRecord,
    grade,
    homework: { ...emptyDailyRecord.homework },
  }
}

function App() {
  const [view, setView] = useState<View>('home')
  const [record, setRecord] = useState<StudentDailyRecord>(() => loadDailyDraft() ?? createEmptyRecord())
  const [feedback, setFeedback] = useState<ParentFeedbackResponse | null>(null)
  const [preferences, setPreferences] = useState<FeedbackPreferences>(() => loadFeedbackPreferences())
  const [records, setRecords] = useState<SavedFeedbackRecord[]>(() => loadFeedbackRecords())
  const [students, setStudents] = useState<StudentProfile[]>(() => loadStudentProfiles())
  const [isGenerating, setIsGenerating] = useState(false)
  const [isViewingSaved, setIsViewingSaved] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    if (view !== 'input') {
      return
    }

    const timeout = window.setTimeout(() => {
      if (hasDraftContent(record)) {
        saveDailyDraft(record)
      } else {
        clearDailyDraft()
      }
    }, 180)

    return () => window.clearTimeout(timeout)
  }, [record, view])

  useEffect(() => {
    if (!toast) {
      return
    }

    const timeout = window.setTimeout(() => setToast(null), 2800)
    return () => window.clearTimeout(timeout)
  }, [toast])

  useEffect(() => {
    saveFeedbackPreferences(preferences)
  }, [preferences])

  const currentSavedRecord = useMemo<SavedFeedbackRecord | null>(() => {
    if (!feedback?.finalText.trim()) {
      return null
    }

    return {
      id: record.id || `${record.name.trim()}-${record.generatedAt || 'latest'}`,
      name: record.name.trim(),
      grade: record.grade,
      generatedAt: record.generatedAt || new Date().toISOString(),
      finalText: feedback.finalText,
      source: feedback.source,
      model: feedback.model,
      details: toDailyInput(record),
    }
  }, [feedback, record])

  const completedToday = useMemo(
    () =>
      new Set(
        records
          .filter((savedRecord) => isToday(savedRecord.generatedAt))
          .map((savedRecord) => savedRecord.name.trim()),
      ),
    [records],
  )

  const isCurrentSaved = useMemo(() => {
    if (!currentSavedRecord) {
      return false
    }
    return records.some(
      (savedRecord) =>
        savedRecord.id === currentSavedRecord.id && savedRecord.finalText === currentSavedRecord.finalText,
    )
  }, [currentSavedRecord, records])

  async function handleGenerate(nextRecord = record) {
    const validationError = validateDailyRecord(nextRecord)
    if (validationError) {
      setError(validationError)
      return
    }

    if (isGenerating) {
      return
    }

    setError('')
    setIsGenerating(true)

    const response = await generateParentFeedback(nextRecord, preferences)
    const generatedAt = new Date().toISOString()
    savePreferredGrade(nextRecord.grade)
    setRecord({ ...nextRecord, generatedAt, finalText: response.finalText })
    setFeedback(response)
    setIsViewingSaved(false)
    setIsGenerating(false)
    setView('result')
  }

  function handleSaveRecord() {
    if (!currentSavedRecord) {
      setToast({ message: '请先保留一段反馈内容', tone: 'warning' })
      return
    }

    const next = saveFeedbackRecord(currentSavedRecord)
    setRecords(next)
    setStudents(rememberStudent(currentSavedRecord.name, currentSavedRecord.grade))
    clearDailyDraft()
    setToast({ message: '已保存到最近记录' })
  }

  function handleStartNew() {
    clearDailyDraft()
    setRecord(createEmptyRecord())
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleSelectStudent(student: StudentProfile) {
    clearDailyDraft()
    setRecord({ ...createEmptyRecord(student.grade), name: student.name })
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleResumeDraft() {
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleOpenRecord(savedRecord: SavedFeedbackRecord) {
    setRecord({
      ...(savedRecord.details ?? createEmptyRecord(savedRecord.grade)),
      id: savedRecord.id,
      name: savedRecord.name,
      generatedAt: savedRecord.generatedAt,
      finalText: savedRecord.finalText,
    })
    setFeedback({ positive: '', issue: '', suggestion: '', finalText: savedRecord.finalText, source: savedRecord.source, model: savedRecord.model })
    setIsViewingSaved(true)
    setView('result')
  }

  function handleFeedbackChange(finalText: string) {
    setFeedback((current) => (current ? { ...current, finalText } : current))
  }

  function handleEditDetails() {
    setRecord(toDailyInput(record))
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleDeleteRecord() {
    if (!record.id) {
      return
    }

    const next = deleteFeedbackRecord(record.id)
    setRecords(next)
    setFeedback(null)
    setIsViewingSaved(false)
    setRecord(createEmptyRecord())
    setToast({ message: '记录已删除' })
    setView('home')
  }

  function handleContinueNext() {
    let nextStudents = students
    if (currentSavedRecord && !isViewingSaved) {
      const next = saveFeedbackRecord(currentSavedRecord)
      setRecords(next)
      nextStudents = rememberStudent(currentSavedRecord.name, currentSavedRecord.grade)
      setStudents(nextStudents)
    }

    const completedAfterSave = new Set(completedToday)
    completedAfterSave.add(record.name.trim())
    const pendingStudent = nextStudents.find(
      (student) => student.name !== record.name.trim() && !completedAfterSave.has(student.name),
    )
    clearDailyDraft()
    setRecord(
      pendingStudent
        ? { ...createEmptyRecord(pendingStudent.grade), name: pendingStudent.name }
        : createEmptyRecord(record.grade),
    )
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
    setToast({
      message: pendingStudent ? `本条已保存，下一位：${pendingStudent.name}` : '本条已保存，可以继续录入下一位',
    })
  }

  function handleReturnHome() {
    if (currentSavedRecord) {
      const next = saveFeedbackRecord(currentSavedRecord)
      setRecords(next)
      setStudents(rememberStudent(currentSavedRecord.name, currentSavedRecord.grade))
      clearDailyDraft()
      setToast({ message: '已保存并返回首页' })
    }

    setFeedback(null)
    setIsViewingSaved(false)
    setRecord(createEmptyRecord(record.grade))
    setError('')
    setView('home')
  }

  function handleResultBack() {
    if (isViewingSaved && currentSavedRecord && !isCurrentSaved) {
      const next = saveFeedbackRecord(currentSavedRecord)
      setRecords(next)
      setStudents(rememberStudent(currentSavedRecord.name, currentSavedRecord.grade))
      setToast({ message: '修改已自动保存' })
    }
    setView(isViewingSaved ? 'home' : 'input')
  }

  function handleRecordChange(value: SetStateAction<StudentDailyRecord>) {
    setError('')
    setRecord((current) => {
      const next = typeof value === 'function' ? value(current) : value
      return toDailyInput(next)
    })
  }

  function handleShareResult(result: ShareResult) {
    if (result === 'shared') {
      setToast({ message: '已打开分享，可以发送给家长' })
    } else if (result === 'copied') {
      setToast({ message: '反馈已复制，可以粘贴发送给家长' })
    } else if (result === 'failed') {
      setToast({ message: '分享未完成，请长按反馈内容手动复制', tone: 'warning' })
    }
  }

  return (
    <AppShell>
      {view === 'home' ? (
        <HomePage
          hasDraft={hasDraftContent(record) && !record.generatedAt}
          records={records}
          students={students}
          onCreate={handleStartNew}
          onOpenRecord={handleOpenRecord}
          onResumeDraft={handleResumeDraft}
          onSelectStudent={handleSelectStudent}
          onExport={() => {
            try { exportBackup(); setToast({ message: '已下载备份，请到晚托工作台设置中导入' }) }
            catch { setToast({ message: '备份导出失败，请保留本机数据并重试', tone: 'warning' }) }
          }}
        />
      ) : null}
      {view === 'input' ? (
        <InputPage
          error={error}
          isGenerating={isGenerating}
          preferences={preferences}
          record={record}
          commonStudents={students}
          setRecord={handleRecordChange}
          setPreferences={setPreferences}
          onBack={() => setView('home')}
          onGenerate={handleGenerate}
        />
      ) : null}
      {view === 'result' && feedback ? (
        <ResultPage
          feedback={feedback}
          canDelete={isViewingSaved && records.some((item) => item.id === record.id)}
          isHistory={isViewingSaved}
          isGenerating={isGenerating}
          isSaved={isCurrentSaved}
          record={record}
          onBack={handleResultBack}
          onCopy={() => setToast({ message: '已复制，可以直接发送给家长' })}
          onCopyFailure={() =>
            setToast({ message: '复制未完成，请长按反馈内容手动复制', tone: 'warning' })
          }
          onDelete={handleDeleteRecord}
          onEditDetails={handleEditDetails}
          onFeedbackChange={handleFeedbackChange}
          onHome={handleReturnHome}
          onNext={handleContinueNext}
          onRegenerate={() => handleGenerate(record)}
          onSave={handleSaveRecord}
          onShareResult={handleShareResult}
        />
      ) : null}
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
    </AppShell>
  )
}

export default App

function isToday(value: string) {
  const date = new Date(value)
  const now = new Date()
  return (
    !Number.isNaN(date.getTime()) &&
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  )
}
