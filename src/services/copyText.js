let currentAttempt = 0

export function cancelPendingCopy() {
  currentAttempt++
}

export async function writeClipboard(text) {
  const attempt = ++currentAttempt
  let copied = false
  try {
    await navigator.clipboard.writeText(text)
    copied = true
  } catch {
    // Browsers can deny clipboard access; allow the user to copy the selected result.
  }
  if (attempt !== currentAttempt) return 'cancelled'
  return copied ? 'copied' : 'failed'
}

export async function copyText(text, element) {
  const status = await writeClipboard(text)
  if (status === 'cancelled' || !element?.isConnected) return 'cancelled'
  // Textareas expose their editable content with LF line endings.
  const isTextarea = element.tagName === 'TEXTAREA'
  if (isTextarea ? element.value !== text.replace(/\r\n?/g, '\n') : element.textContent !== text) return 'cancelled'
  if (status === 'copied') return 'copied'
  if (isTextarea && text) {
    element.focus()
    element.select()
    return 'selected'
  }
  const selection = element.ownerDocument.getSelection()
  if (!selection || !text) return 'failed'
  const range = element.ownerDocument.createRange()
  range.selectNodeContents(element)
  selection.removeAllRanges()
  selection.addRange(range)
  return 'selected'
}
