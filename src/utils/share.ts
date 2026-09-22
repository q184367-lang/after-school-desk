import { copyText } from './clipboard'

export type ShareResult = 'shared' | 'copied' | 'cancelled' | 'failed'

export async function shareFeedback(name: string, text: string): Promise<ShareResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `${name}今日学习反馈`,
        text,
      })
      return 'shared'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled'
      }
    }
  }

  return (await copyText(text)) ? 'copied' : 'failed'
}
