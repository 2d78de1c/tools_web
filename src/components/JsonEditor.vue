<script setup>
import { onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, selectAll } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldInside, foldKeymap, foldService, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { json } from '@codemirror/lang-json'
import { classHighlighter } from '@lezer/highlight'
import triangle from '../assets/octicons/triangle-down.svg'

const props = defineProps({
  readonly: Boolean,
  text: { type: String, default: '' }
})
const emit = defineEmits(['edit', 'format'])
const host = ref(null)
let view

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
    doc: props.text,
    extensions: [
      json(), lineNumbers(), foldService.of(foldCompactJson), foldGutter({ markerDOM: foldMarker }),
      bracketMatching(), syntaxHighlighting(classHighlighter),
      EditorView.contentAttributes.of({
        'aria-label': props.readonly ? 'JSON 结果' : 'JSON 文本',
        'aria-readonly': String(props.readonly),
        autocapitalize: 'off', spellcheck: 'false', tabindex: '0'
      }),
      props.readonly ? [EditorState.readOnly.of(true), EditorView.editable.of(false)] : [
        placeholder('在此输入或粘贴 JSON 文本'),
        history(),
        keymap.of([{ key: 'Mod-Enter', run: () => { emit('format'); return true } }, ...historyKeymap]),
        EditorView.updateListener.of(update => {
          if (update.docChanged) emit('edit', update.state.doc.lines)
        })
      ],
      keymap.of([...defaultKeymap, ...foldKeymap])
    ]
  })
})
onActivated(() => view.requestMeasure())
onBeforeUnmount(() => view.destroy())

function replace(text) {
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    selection: { anchor: 0 },
    effects: EditorView.scrollIntoView(0, { y: 'start', x: 'start' })
  })
}
watch(() => props.text, replace)

function focus(position = 0) {
  const anchor = Math.min(position, view.state.doc.length)
  view.dispatch({ selection: { anchor }, scrollIntoView: true })
  view.focus()
}

defineExpose({
  getText: () => view.state.doc.toString(),
  replace,
  focus,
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
.json-editor :deep(.cm-scroller) { font: 15px/1.55 var(--mono); }
.json-editor :deep(.cm-content) { padding: 7px 0; caret-color: #13141a; }
.json-editor :deep(.cm-line) { padding: 0 9px 0 6px; }
.json-editor :deep(.tok-propertyName), .json-editor :deep(.tok-string) { color: #875298; }
.json-editor :deep(.tok-number) { color: #1867a6; }
.json-editor :deep(.tok-bool), .json-editor :deep(.tok-keyword) { color: #bd651b; }
.json-editor :deep(.cm-placeholder) { color: #89909d; font: 14px/1.55 -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
.json-editor :deep(.cm-gutters) { background: #f7f7f7; border-right: 1px solid #ddd; color: #858992; }
.json-editor :deep(.cm-lineNumbers .cm-gutterElement) { padding: 0 2px 0 8px; min-width: 26px; }
.json-editor :deep(.cm-foldGutter .cm-gutterElement) { padding: 0 3px 0 0; }
.json-editor :deep(.cm-foldGutter img) { width: 13px; height: 13px; vertical-align: middle; opacity: .45; }
.json-editor :deep(.cm-foldGutter img:hover) { opacity: 1; }
.json-editor :deep(.cm-foldGutter .folded) { transform: rotate(-90deg); }
@media (max-width: 600px) {
  .json-editor :deep(.cm-scroller) { font-size: 16px; }
}
</style>
