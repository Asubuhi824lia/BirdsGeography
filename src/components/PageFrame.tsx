import { useEffect } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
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
        <nav className="page-bar-inner">
          <span className="page-links">
            <Link
              to="/"
              className={setsActive ? 'text-link is-active' : 'text-link'}
              aria-current={setsActive ? 'page' : undefined}
            >
              Подборки
            </Link>
            <NavLink to="/birds" className={linkClass}>
              Карточки
            </NavLink>
          </span>
          <NavLink to="/atlas" className={(state) => `page-atlas ${linkClass(state)}`}>
            Атлас
          </NavLink>
        </nav>
      </header>
      <div className="sheet">{children}</div>
    </div>
  )
}
