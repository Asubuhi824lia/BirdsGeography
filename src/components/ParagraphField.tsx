import { useLayoutEffect, useRef } from 'react'
import type { CompositionEvent, FormEvent } from 'react'

export function ParagraphField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const composing = useRef(false)

  useLayoutEffect(() => {
    const node = ref.current
    if (!node || composing.current) return
    if (readParagraphs(node) === value) return
    writeParagraphs(node, value)
  }, [value])

  function publish(node: HTMLDivElement) {
    if (!isNormalized(node)) {
      const text = readParagraphs(node)
      const offset = caretOffset(node)
      writeParagraphs(node, text)
      if (offset !== null) setCaret(node, offset)
    }
    onChange(readParagraphs(node))
  }

  function onInput(event: FormEvent<HTMLDivElement>) {
    if (composing.current) return
    publish(event.currentTarget)
  }

  function onCompositionEnd(event: CompositionEvent<HTMLDivElement>) {
    composing.current = false
    publish(event.currentTarget)
  }

  return (
    <label className="field">
      <span>{label}</span>
      <div
        ref={ref}
        className="paragraph-field"
        contentEditable
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        onInput={onInput}
        onCompositionStart={() => {
          composing.current = true
        }}
        onCompositionEnd={onCompositionEnd}
      />
    </label>
  )
}

function writeParagraphs(node: HTMLElement, value: string) {
  node.replaceChildren()
  if (!value) return
  for (const part of value.split('\n')) {
    const paragraph = document.createElement('p')
    if (part) paragraph.textContent = part
    else paragraph.append(document.createElement('br'))
    node.append(paragraph)
  }
}

function isNormalized(node: HTMLElement) {
  return [...node.childNodes].every((child) => {
    if (!(child instanceof HTMLParagraphElement)) return false
    return [...child.childNodes].every((inner) => inner.nodeType === Node.TEXT_NODE || inner instanceof HTMLBRElement)
  })
}

function readParagraphs(root: HTMLElement) {
  if (root.childNodes.length === 0) return ''
  return blocksOf(root)
    .map((block) => (block.textContent ?? '').replaceAll('\u00a0', ' ').replaceAll('\n', ''))
    .join('\n')
}

function blocksOf(root: HTMLElement) {
  return [...root.childNodes].filter((node) => {
    if (node.nodeType === Node.TEXT_NODE) return Boolean(node.textContent)
    return node instanceof HTMLElement
  })
}

function caretOffset(root: HTMLElement) {
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0) return null
  const anchor = selection.anchorNode
  const point = selection.anchorOffset
  if (!anchor || !root.contains(anchor)) return null
  const blocks = blocksOf(root)
  let offset = 0
  for (const block of blocks) {
    if (block === anchor || block.contains(anchor)) return offset + offsetInBlock(block, anchor, point)
    offset += (block.textContent ?? '').replaceAll('\n', '').length + 1
  }
  return null
}

function offsetInBlock(block: Node, target: Node, point: number) {
  if (target.nodeType === Node.TEXT_NODE && block.contains(target)) {
    const range = document.createRange()
    range.selectNodeContents(block)
    range.setEnd(target, point)
    return range.toString().replaceAll('\n', '').length
  }
  if (block === target && target instanceof HTMLElement) {
    let count = 0
    for (let index = 0; index < point; index += 1) count += target.childNodes[index]?.textContent?.length ?? 0
    return count
  }
  return (block.textContent ?? '').length
}

function setCaret(root: HTMLElement, target: number) {
  const blocks = [...root.querySelectorAll(':scope > p')]
  let remaining = target
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index]
    if (!block) continue
    const textNode = [...block.childNodes].find((child) => child.nodeType === Node.TEXT_NODE)
    const length = textNode?.textContent?.length ?? 0
    if (remaining <= length || index === blocks.length - 1) {
      const range = document.createRange()
      if (textNode) range.setStart(textNode, Math.min(remaining, length))
      else {
        range.setStart(block, 0)
      }
      range.collapse(true)
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
      return
    }
    remaining -= length + 1
  }
}
