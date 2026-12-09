import { useEffect, useState } from 'react'
import logo from './assets/logo-mark.png'
import { ProjectsPage } from './pages/Projects'
import { SettingsPage } from './pages/Settings'

type Page = 'settings' | 'projects'

export default function App() {
  const [page, setPage] = useState<Page>('projects')
  const [locked, setLocked] = useState(false)

  useEffect(() => {
    void window.gitflow.getSettings().then((settings) => {
      if (!settings.hasToken || !settings.gitName || !settings.gitEmail) setPage('settings')
    })
  }, [])

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img className="mark" src={logo} alt="" />
          <div>
            <h1>Git Fellow</h1>
            <p>Git - CI/CD - FTP</p>
          </div>
        </div>
        <nav className="nav">
          <button
            type="button"
            className={page === 'settings' ? 'active' : ''}
            disabled={locked}
            onClick={() => setPage('settings')}
          >
            Git settings
          </button>
          <button
            type="button"
            className={page === 'projects' ? 'active' : ''}
            disabled={locked}
            onClick={() => setPage('projects')}
          >
            Projects
          </button>
        </nav>
        <div className="sidebar-note">
          <p>Settings stay on this computer.</p>
          <p className="copyright">
            © Human-led by Ionut {' '}
            <button
              type="button"
              className="sidebar-link"
              onClick={() => void window.gitflow.openExternal('https://emotionstudios.net')}
            >
              emotionstudios.net
            </button>
            <br />accelerated with Grok Build
          </p>
        </div>
      </aside>
      <main className="main">
        {page === 'settings' ? (
          <SettingsPage />
        ) : (
          <ProjectsPage onOpenSettings={() => setPage('settings')} onLock={setLocked} />
        )}
      </main>
    </div>
  )
}
