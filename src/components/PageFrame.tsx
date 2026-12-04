import { useEffect } from 'react'
import { NavLink } from 'react-router'
import type { ReactNode } from 'react'

function linkClass({ isActive }: { isActive: boolean }) {
  return isActive ? 'text-link is-active' : 'text-link'
}

export function PageFrame({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = title
    return () => {
      document.title = 'География мира'
    }
  }, [title])

  return (
    <div className="page">
      <header className="page-bar">
        <NavLink to="/" end className={linkClass}>
          Карта
        </NavLink>
        <NavLink to="/birds" className={linkClass}>
          Карточки
        </NavLink>
      </header>
      <div className="sheet">{children}</div>
    </div>
  )
}
