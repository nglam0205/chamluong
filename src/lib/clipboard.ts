export async function copyTextToClipboard(text: string): Promise<boolean> {
  const hasSecureClipboard =
    typeof navigator !== 'undefined' &&
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    !!navigator.clipboard?.writeText

  if (hasSecureClipboard) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fallback bên dưới, cần thiết trên một số trình duyệt điện thoại.
    }
  }

  if (typeof document === 'undefined') return false

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('aria-hidden', 'true')
  textarea.style.position = 'fixed'
  textarea.style.top = '-1000px'
  textarea.style.left = '-1000px'
  textarea.style.opacity = '0'
  textarea.style.fontSize = '16px'
  textarea.contentEditable = 'true'
  textarea.readOnly = true
  document.body.appendChild(textarea)

  const selection = document.getSelection()
  const previousRange =
    selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null

  let copied = false
  try {
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    copied = document.execCommand('copy')
  } catch {
    copied = false
  } finally {
    textarea.remove()
    if (previousRange && selection) {
      selection.removeAllRanges()
      selection.addRange(previousRange)
    }
  }

  return copied
}
