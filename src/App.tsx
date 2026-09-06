import type { SetStateAction } from 'react'
import { useEffect, useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { Toast } from './components/Toast'
import { emptyDailyRecord } from './data/demo'
import { HomePage } from './pages/HomePage'
import { InputPage } from './pages/InputPage'
import { ResultPage } from './pages/ResultPage'
import { generateParentFeedback } from './services/ai'
import type { ParentFeedbackResponse, SavedFeedbackRecord, StudentDailyRecord } from './types/feedback'
import {
  clearDailyDraft,
  hasDraftContent,
  loadDailyDraft,
  loadFeedbackRecords,
  saveDailyDraft,
  saveFeedbackRecord,
} from './utils/storage'
import { validateDailyRecord } from './utils/validation'

type View = 'home' | 'input' | 'result'
type ToastState = { message: string; tone?: 'success' | 'warning' }

function createEmptyRecord(grade: StudentDailyRecord['grade'] = '五年级'): StudentDailyRecord {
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
  const [records, setRecords] = useState<SavedFeedbackRecord[]>(() => loadFeedbackRecords())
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

  const currentSavedRecord = useMemo<SavedFeedbackRecord | null>(() => {
    if (!feedback) {
      return null
    }

    return {
      id: record.id || `${record.name.trim()}-${record.generatedAt || 'latest'}`,
      name: record.name.trim(),
      grade: record.grade,
      generatedAt: record.generatedAt || new Date().toISOString(),
      finalText: feedback.finalText,
    }
  }, [feedback, record])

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

    const response = await generateParentFeedback(nextRecord)
    const generatedAt = new Date().toISOString()
    setRecord({ ...nextRecord, generatedAt, finalText: response.finalText })
    setFeedback(response)
    setIsViewingSaved(false)
    setIsGenerating(false)
    setView('result')
  }

  function handleSaveRecord() {
    if (!currentSavedRecord) {
      return
    }

    const next = saveFeedbackRecord(currentSavedRecord)
    setRecords(next)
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

  function handleResumeDraft() {
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleOpenRecord(savedRecord: SavedFeedbackRecord) {
    setRecord({
      ...createEmptyRecord(savedRecord.grade),
      id: savedRecord.id,
      name: savedRecord.name,
      generatedAt: savedRecord.generatedAt,
      finalText: savedRecord.finalText,
    })
    setFeedback({ positive: '', issue: '', suggestion: '', finalText: savedRecord.finalText })
    setIsViewingSaved(true)
    setView('result')
  }

  function handleContinueNext() {
    if (currentSavedRecord && !isViewingSaved) {
      const next = saveFeedbackRecord(currentSavedRecord)
      setRecords(next)
      setToast({ message: '本条已保存，可以继续录入下一位' })
    }

    const nextGrade = record.grade
    clearDailyDraft()
    setRecord(createEmptyRecord(nextGrade))
    setFeedback(null)
    setIsViewingSaved(false)
    setError('')
    setView('input')
  }

  function handleRecordChange(value: SetStateAction<StudentDailyRecord>) {
    setError('')
    setRecord((current) => {
      const next = typeof value === 'function' ? value(current) : value
      const { id: _id, generatedAt: _generatedAt, finalText: _finalText, ...editable } = next
      return editable
    })
  }

  return (
    <AppShell>
      {view === 'home' ? (
        <HomePage
          hasDraft={hasDraftContent(record) && !record.generatedAt}
          records={records}
          onCreate={handleStartNew}
          onOpenRecord={handleOpenRecord}
          onResumeDraft={handleResumeDraft}
        />
      ) : null}
      {view === 'input' ? (
        <InputPage
          error={error}
          isGenerating={isGenerating}
          record={record}
          setRecord={handleRecordChange}
          onBack={() => setView('home')}
          onGenerate={handleGenerate}
        />
      ) : null}
      {view === 'result' && feedback ? (
        <ResultPage
          feedback={feedback}
          isHistory={isViewingSaved}
          isGenerating={isGenerating}
          record={record}
          onBack={() => setView(isViewingSaved ? 'home' : 'input')}
          onCopy={() => setToast({ message: '已复制，可以直接发送给家长' })}
          onCopyFailure={() =>
            setToast({ message: '复制未完成，请长按反馈内容手动复制', tone: 'warning' })
          }
          onNext={handleContinueNext}
          onRegenerate={() => handleGenerate(record)}
          onSave={handleSaveRecord}
        />
      ) : null}
      {toast ? <Toast message={toast.message} tone={toast.tone} onClose={() => setToast(null)} /> : null}
    </AppShell>
  )
}

export default App
