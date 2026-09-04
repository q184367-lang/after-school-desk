import type { SetStateAction } from 'react'
import { useMemo, useState } from 'react'
import { AppShell } from './components/AppShell'
import { Toast } from './components/Toast'
import { emptyDailyRecord } from './data/demo'
import { HomePage } from './pages/HomePage'
import { InputPage } from './pages/InputPage'
import { ResultPage } from './pages/ResultPage'
import { generateParentFeedback } from './services/ai'
import type { ParentFeedbackResponse, SavedFeedbackRecord, StudentDailyRecord } from './types/feedback'
import { loadFeedbackRecords, saveFeedbackRecord } from './utils/storage'
import { validateDailyRecord } from './utils/validation'

type View = 'home' | 'input' | 'result'

function App() {
  const [view, setView] = useState<View>('home')
  const [record, setRecord] = useState<StudentDailyRecord>({ ...emptyDailyRecord })
  const [feedback, setFeedback] = useState<ParentFeedbackResponse | null>(null)
  const [records, setRecords] = useState<SavedFeedbackRecord[]>(() => loadFeedbackRecords())
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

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
    setIsGenerating(false)
    setView('result')
  }

  function handleSaveRecord() {
    if (!currentSavedRecord) {
      return
    }

    const next = saveFeedbackRecord(currentSavedRecord)
    setRecords(next)
    setToast('已保存到最近记录')
  }

  function handleStartNew() {
    setRecord({ ...emptyDailyRecord })
    setFeedback(null)
    setError('')
    setView('input')
  }

  function handleRecordChange(value: SetStateAction<StudentDailyRecord>) {
    setError('')
    setRecord(value)
  }

  return (
    <AppShell>
      {view === 'home' ? <HomePage records={records} onCreate={handleStartNew} /> : null}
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
          isGenerating={isGenerating}
          record={record}
          onBack={() => setView('input')}
          onCopy={() => setToast('已复制，可以直接发送给家长')}
          onRegenerate={() => handleGenerate(record)}
          onSave={handleSaveRecord}
        />
      ) : null}
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
    </AppShell>
  )
}

export default App
