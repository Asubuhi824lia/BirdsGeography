export function NameNote({
  name,
  etymology,
  className,
  title,
}: {
  name: string
  etymology: string
  className?: string
  title?: string
}) {
  const note = etymology.trim()
  if (!note) {
    return (
      <span className={className} title={title}>
        {name}
      </span>
    )
  }
  return (
    <span className="name-with-note">
      <span className={className ? `${className} has-etymology` : 'has-etymology'}>{name}</span>
      <span className="etymology-tip" role="tooltip" aria-hidden="true">
        {note}
      </span>
    </span>
  )
}
