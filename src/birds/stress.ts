const STRESS = '\u0301'
const VOWELS = new Set([...'аеёиоуыэюяАЕЁИОУЫЭЮЯ'])

export interface NameGlyph {
  base: string
  stressed: boolean
  vowel: boolean
  boundary: boolean
}

function isBoundary(char: string) {
  return /\s/u.test(char) || char === '-' || char === '–' || char === '—' || char === '‐'
}

export function nameGlyphs(text: string): NameGlyph[] {
  const glyphs: NameGlyph[] = []
  for (const char of text) {
    if ((char === STRESS || /\p{M}/u.test(char)) && glyphs.length > 0) {
      const last = glyphs[glyphs.length - 1]
      if (last && char === STRESS) last.stressed = true
      continue
    }
    glyphs.push({
      base: char,
      stressed: false,
      vowel: VOWELS.has(char),
      boundary: isBoundary(char),
    })
  }
  return glyphs
}

export function applyStress(text: string, vowelIndex: number): string {
  const glyphs = nameGlyphs(text)
  const target = glyphs[vowelIndex]
  if (!target?.vowel) return text
  let start = vowelIndex
  while (start > 0 && !glyphs[start - 1]?.boundary) start -= 1
  let end = vowelIndex
  while (end < glyphs.length - 1 && !glyphs[end + 1]?.boundary) end += 1
  const wasStressed = target.stressed
  for (let index = start; index <= end; index += 1) {
    const glyph = glyphs[index]
    if (glyph) glyph.stressed = false
  }
  if (!wasStressed) target.stressed = true
  return glyphs.map((glyph) => glyph.base + (glyph.stressed ? STRESS : '')).join('')
}
