let currentAttempt = 0

export function cancelPendingCopy() {
  currentAttempt++
}

export async function copyText(text, element) {
  const attempt = ++currentAttempt
  let copied = false
  try {
    await navigator.clipboard.writeText(text)
    copied = true
  } catch {
    // Browsers can deny clipboard access; allow the user to copy the selected result.
  }
  if (attempt !== currentAttempt || !element?.isConnected || element.textContent !== text) return 'cancelled'
  if (copied) return 'copied'
  const selection = element.ownerDocument.getSelection()
  if (!selection || !text) return 'failed'
  const range = element.ownerDocument.createRange()
  range.selectNodeContents(element)
  selection.removeAllRanges()
  selection.addRange(range)
  return 'selected'
}
