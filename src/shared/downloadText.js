export function downloadText(filename, text, mimeType) {
  const file = new Blob([text], { type: mimeType + ';charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
