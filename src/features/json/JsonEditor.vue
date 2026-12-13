<script setup>
import { onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Compartment, StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, highlightActiveLine, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, isolateHistory, selectAll } from '@codemirror/commands'
import { bracketMatching, foldAll, foldGutter, foldInside, foldKeymap, foldService, syntaxHighlighting, syntaxTree, unfoldAll } from '@codemirror/language'
import { json } from '@codemirror/lang-json'
import { classHighlighter } from '@lezer/highlight'
import triangle from '../../assets/octicons/triangle-down.svg'

const props = defineProps({
  wrap: Boolean,
  errorAt: Number
})
const emit = defineEmits(['change', 'edit', 'format'])
const host = ref(null)
const wrapping = new Compartment()
const markError = StateEffect.define()
let view

const errorHighlight = StateField.define({
  create: () => Decoration.none,
  update(value, transaction) {
    if (transaction.docChanged) return Decoration.none
    for (const effect of transaction.effects) {
      if (!effect.is(markError)) continue
      const pos = effect.value
      if (pos == null) return Decoration.none
      const line = transaction.newDoc.lineAt(pos)
      const marks = [Decoration.line({ class: 'json-error-line' }).range(line.from)]
      if (pos < line.to) marks.push(Decoration.mark({ class: 'json-error-char' }).range(pos, pos + 1))
      return Decoration.set(marks)
    }
    return value
  },
  provide: field => EditorView.decorations.from(field)
})

// CodeMirror normally offers folding only for nodes spanning several lines.
function foldCompactJson(state) {
  if (state.doc.lines !== 1) return null
  const root = syntaxTree(state).topNode.firstChild
  if (!root || !['Object', 'Array'].includes(root.name) || root.lastChild?.type.isError) return null
  return foldInside(root)
}

function foldMarker(open) {
  const marker = document.createElement('img')
  marker.src = triangle
  marker.alt = ''
  marker.title = open ? '折叠该节点' : '展开该节点'
  if (!open) marker.className = 'folded'
  return marker
}

onMounted(() => {
  view = new EditorView({
    parent: host.value,
    extensions: [
      json(), lineNumbers(), foldService.of(foldCompactJson), foldGutter({ markerDOM: foldMarker }),
      bracketMatching(), syntaxHighlighting(classHighlighter), wrapping.of(props.wrap ? EditorView.lineWrapping : []),
      EditorView.contentAttributes.of({
        'aria-label': 'JSON 文本',
        autocapitalize: 'off', spellcheck: 'false', tabindex: '0'
      }),
      placeholder('在此输入或粘贴 JSON 文本'),
      history(), highlightActiveLine(), errorHighlight,
      keymap.of([
        { key: 'Mod-Enter', run: () => { emit('format'); return true } },
        ...historyKeymap, ...defaultKeymap, ...foldKeymap
      ]),
      EditorView.updateListener.of(update => {
        if (!update.docChanged) return
        const isEvent = name => update.transactions.some(tr => tr.isUserEvent(name))
        emit('change', update.state.doc)
        if (!isEvent('convert')) {
          emit('edit', {
            pasted: isEvent('input.paste'),
            atEnd: update.state.selection.main.head === update.state.doc.length,
            undo: isEvent('undo') || isEvent('redo')
          })
        }
      })
    ]
  })
})
onActivated(() => view.requestMeasure())
onBeforeUnmount(() => view.destroy())

// Formatting only changes whitespace. Keep the selection next to the same token
// when formatting a draft while the user is typing.
function mappedPosition(before, after, pos) {
  if (pos === before.length) return after.length
  let j = 0
  for (let i = 0; i < pos; i++) {
    if (before[i] !== after[j]) {
      if (/\s/.test(before[i])) continue
      while (j < after.length && /\s/.test(after[j])) j++
    }
    j++
  }
  return j
}

function replace(text, keepCursor = false) {
  const before = view.state.doc.toString()
  if (before === text) return
  const { anchor, head } = view.state.selection.main
  const start = keepCursor ? mappedPosition(before, text, anchor) : 0
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    selection: { anchor: start, head: keepCursor && head !== anchor ? mappedPosition(before, text, head) : start },
    userEvent: 'convert',
    annotations: isolateHistory.of('full'),
    scrollIntoView: keepCursor && view.hasFocus
  })
  if (!keepCursor) {
    view.scrollDOM.scrollTop = 0
    view.scrollDOM.scrollLeft = 0
  }
}

watch(() => props.wrap, wrap => view.dispatch({ effects: wrapping.reconfigure(wrap ? EditorView.lineWrapping : []) }))
watch(() => props.errorAt, pos => view.dispatch({ effects: markError.of(pos) }))

function focus(position = 0) {
  const anchor = Math.min(position, view.state.doc.length)
  view.dispatch({ selection: { anchor }, scrollIntoView: true })
  view.focus()
}

defineExpose({
  replace,
  focus,
  foldAll: () => foldAll(view),
  unfoldAll: () => unfoldAll(view),
  selectAll() {
    view.focus()
    selectAll(view)
  }
})
</script>

<template>
  <div ref="host" class="json-editor"></div>
</template>

<style scoped>
.json-editor { min-width: 0; background: white; }
.json-editor :deep(.cm-editor) { height: 100%; color: #202124; }
.json-editor :deep(.cm-editor.cm-focused) { outline: none; }
.json-editor :deep(.cm-scroller) { font: 14px/1.65 var(--mono); overscroll-behavior-x: contain; }
.json-editor :deep(.cm-content) { padding: 12px 0; caret-color: var(--ink); }
.json-editor :deep(.cm-line) { padding: 0 12px 0 10px; }
.json-editor :deep(.cm-activeLine) { background: transparent; }
.json-editor :deep(.cm-focused .cm-activeLine) { background: #f5f6ff; }
.json-editor :deep(.cm-line.json-error-line) { background: #fff0ef; }
.json-editor :deep(.json-error-char) { background: #ffd3cc; text-decoration: underline wavy #c5362d; }
.json-editor :deep(.tok-propertyName) { color: #334db1; }
.json-editor :deep(.tok-string) { color: #087355; }
.json-editor :deep(.tok-number) { color: #ae4909; }
.json-editor :deep(.tok-bool), .json-editor :deep(.tok-keyword) { color: #8936a8; }
.json-editor :deep(.cm-placeholder) { color: #777e91; font: 14px/1.55 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
.json-editor :deep(.cm-gutters) { background: #fafbfe; border-right: 1px solid #edf0f6; color: #7a8195; }
.json-editor :deep(.cm-lineNumbers .cm-gutterElement) { padding: 0 4px 0 8px; min-width: 26px; }
.json-editor :deep(.cm-foldGutter .cm-gutterElement) { padding: 0 3px 0 0; }
.json-editor :deep(.cm-foldGutter img) { width: 13px; height: 13px; vertical-align: middle; opacity: .45; }
.json-editor :deep(.cm-foldGutter img:hover) { opacity: 1; }
.json-editor :deep(.cm-foldGutter .folded) { transform: rotate(-90deg); }
@media (max-width: 600px) {
  .json-editor :deep(.cm-scroller) { font-size: 16px; }
}
</style>
