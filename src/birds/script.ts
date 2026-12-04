const LATIN = /^(?:[\p{Script=Latin}\p{M}]|[\s'’ʼ]|\p{Pd})*$/u
const CYRILLIC = /^(?:[\p{Script=Cyrillic}\p{M}]|[\s'’ʼ]|\p{Pd})*$/u

export function isLatinText(value: string) {
  return LATIN.test(value)
}

export function isCyrillicText(value: string) {
  return CYRILLIC.test(value)
}

export function scriptState(value: string, kind: 'latin' | 'cyrillic') {
  if (!value.trim()) return ''
  const valid = kind === 'latin' ? isLatinText(value) : isCyrillicText(value)
  return valid ? 'is-valid' : 'is-invalid'
}
