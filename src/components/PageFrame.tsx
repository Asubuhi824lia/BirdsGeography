import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router'
import type { ReactNode } from 'react'

function linkClass({ isActive }: { isActive: boolean }) {
  return isActive ? 'text-link is-active' : 'text-link'
}

export function PageFrame({ title, children }: { title: string; children: ReactNode }) {
  const { pathname } = useLocation()
  const setsActive = pathname === '/' || pathname.startsWith('/sets')

  useEffect(() => {
    document.title = title
    return () => {
      document.title = 'География мира'
    }
  }, [title])

  return (
    <div className="page">
      <header className="page-bar">
        <NavLink to="/" end className={setsActive ? 'text-link is-active' : 'text-link'}>
          Подборки
        </NavLink>
        <NavLink to="/birds" className={linkClass}>
          Карточки
        </NavLink>
        <NavLink to="/atlas" className={linkClass}>
          Атлас
        </NavLink>
      </header>
      <div className="sheet">{children}</div>
    </div>
  )
}
