import { applyStress, nameGlyphs } from '../birds/stress'

export function StressMarks({
  value,
  onChange,
  hint = false,
}: {
  value: string
  onChange: (value: string) => void
  hint?: boolean
}) {
  const glyphs = nameGlyphs(value)
  if (!glyphs.some((glyph) => glyph.vowel)) return null

  return (
    <div className="stress-editor">
      <p className="stress-line" aria-label="Ударения">
        {glyphs.map((glyph, index) => {
          if (!glyph.vowel) {
            return (
              <span key={`${index}-${glyph.base}`} className={glyph.boundary ? 'stress-gap' : undefined}>
                {glyph.base}
              </span>
            )
          }
          return (
            <button
              key={`${index}-${glyph.base}`}
              type="button"
              className={glyph.stressed ? 'stress-vowel is-on' : 'stress-vowel'}
              aria-pressed={glyph.stressed}
              aria-label={glyph.stressed ? `Снять ударение с «${glyph.base}»` : `Ударение на «${glyph.base}»`}
              onClick={() => onChange(applyStress(value, index))}
            >
              {glyph.base}
              {glyph.stressed ? '\u0301' : ''}
            </button>
          )
        })}
      </p>
      {hint && <p className="stress-hint">Нажмите на гласную. В каждом слове одно ударение.</p>}
    </div>
  )
}
