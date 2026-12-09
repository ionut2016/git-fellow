import { useCallback, useEffect, useRef, useState } from 'react'
import type { DiscoveredRepo, ProjectRecord } from '../../shared/types'
import { NewProject } from './NewProject'

const PAGE_SIZE = 10

type Props = {
  onOpenSettings: () => void
  onLock: (locked: boolean) => void
}

export function ProjectsPage({ onOpenSettings, onLock }: Props) {
  const [projects, setProjects] = useState<ProjectRecord[]>([])
  const [discovered, setDiscovered] = useState<DiscoveredRepo[]>([])
  const [savedShown, setSavedShown] = useState(PAGE_SIZE)
  const [discoveredShown, setDiscoveredShown] = useState(PAGE_SIZE)
  const [creating, setCreating] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const [settingsReady, setSettingsReady] = useState(true)

  const refresh = useCallback(async () => {
    setError(null)
    const [settings, saved, found] = await Promise.all([
      window.gitflow.getSettings(),
      window.gitflow.listProjects(),
      window.gitflow.scanProjects()
    ])
    setSettingsReady(Boolean(settings.gitName && settings.gitEmail && settings.hasToken && settings.projectsFolder))
    setProjects(saved)
    setDiscovered(found)
    setSavedShown(PAGE_SIZE)
    setDiscoveredShown(PAGE_SIZE)
    setReady(true)
  }, [])

  useEffect(() => {
    void refresh().catch((loadError: unknown) => {
      setError(loadError instanceof Error ? loadError.message : 'Projects could not be loaded.')
      setReady(true)
    })
  }, [refresh])

  const loadMoreSaved = useCallback(() => {
    setSavedShown((current) => current + PAGE_SIZE)
  }, [])

  const loadMoreDiscovered = useCallback(() => {
    setDiscoveredShown((current) => current + PAGE_SIZE)
  }, [])

  async function addDiscovered(localPath: string) {
    setError(null)
    try {
      await window.gitflow.saveDiscovered(localPath)
      await refresh()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'That folder could not be saved.')
    }
  }

  async function remove(id: string) {
    setError(null)
    try {
      await window.gitflow.removeProject(id)
      setConfirmId(null)
      await refresh()
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'The project could not be removed from the list.')
    }
  }

  if (creating) {
    return (
      <NewProject
        onLock={onLock}
        onCancel={() => {
          onLock(false)
          setCreating(false)
        }}
        onCreated={() => {
          onLock(false)
          setCreating(false)
          void refresh()
        }}
      />
    )
  }

  const visibleSaved = projects.slice(0, savedShown)
  const visibleDiscovered = discovered.slice(0, discoveredShown)

  return (
    <section>
      <header className="page-head">
        <div>
          <p className="eyebrow">
            {ready ? `${projects.length} saved · ${discovered.length} found in folder` : 'Loading projects'}
          </p>
          <h2>Projects</h2>
          <p className="lede">Repositories saved in Git Fellow, plus Git repos already in your projects folder.</p>
        </div>
        <button type="button" className="btn primary" disabled={!settingsReady} onClick={() => setCreating(true)}>
          New project
        </button>
      </header>

      {!settingsReady && ready ? (
        <div className="banner">
          <p>Save your Git name, email, and token before creating a project.</p>
          <button type="button" className="btn" onClick={onOpenSettings}>
            Open Git settings
          </button>
        </div>
      ) : null}
      {error ? <div className="notice">{error}</div> : null}

      {!ready ? <p className="hint">Loading projects…</p> : null}

      {ready && projects.length === 0 ? (
        <div className="empty">
          <strong>No saved projects yet.</strong>
          <p className="hint">Create one when your Git settings are in place, or add a repository that is already in the projects folder.</p>
        </div>
      ) : null}

      <div className="project-list">
        {visibleSaved.map((project) => (
          <article className="project-card" key={project.id}>
            <h3>{project.name}</h3>
            <PathList localPath={project.localPath} remoteUrl={project.githubUrl || 'No GitHub remote recorded'} />
            <div className="chips">
              <span className="chip">{triggerLabel(project)}</span>
              {project.ftpHost ? (
                <span className="chip">
                  {project.ftpHost}
                  {project.ftpRemoteDir ? ` ${project.ftpRemoteDir}` : ''}
                </span>
              ) : null}
              <span className="chip">main and dev</span>
            </div>
            {project.owner && project.repo ? <DeploySwitch owner={project.owner} repo={project.repo} /> : null}
            <div className="card-actions">
              <button type="button" className="btn" onClick={() => void window.gitflow.openPath(project.localPath)}>
                Open folder
              </button>
              {project.githubUrl ? (
                <button type="button" className="btn" onClick={() => void window.gitflow.openExternal(project.githubUrl)}>
                  View on GitHub
                </button>
              ) : null}
              {confirmId === project.id ? (
                <>
                  <span className="hint">Remove from this list only. The repository and folder stay where they are.</span>
                  <button type="button" className="btn danger" onClick={() => void remove(project.id)}>
                    Confirm remove
                  </button>
                  <button type="button" className="btn ghost" onClick={() => setConfirmId(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" className="btn ghost" onClick={() => setConfirmId(project.id)}>
                  Remove from list
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      <LoadMore shown={visibleSaved.length} total={projects.length} onLoad={loadMoreSaved} />

      {discovered.length > 0 ? (
        <>
          <h3 className="section-label">Already in the projects folder</h3>
          <div className="found-list">
            {visibleDiscovered.map((repo) => (
              <article className="project-card" key={repo.localPath}>
                <h3>{repo.name}</h3>
                <PathList localPath={repo.localPath} remoteUrl={repo.remoteUrl || 'No origin remote'} />
                {repo.owner && repo.repo ? <DeploySwitch owner={repo.owner} repo={repo.repo} /> : null}
                <div className="card-actions">
                  <button type="button" className="btn" onClick={() => void addDiscovered(repo.localPath)}>
                    Save in Git Fellow
                  </button>
                  <button type="button" className="btn ghost" onClick={() => void window.gitflow.openPath(repo.localPath)}>
                    Open folder
                  </button>
                </div>
              </article>
            ))}
          </div>
          <LoadMore shown={visibleDiscovered.length} total={discovered.length} onLoad={loadMoreDiscovered} />
        </>
      ) : null}
    </section>
  )
}

function PathList({ localPath, remoteUrl }: { localPath: string; remoteUrl: string }) {
  return (
    <div className="path-list">
      <p className="path-row">
        <span className="path-icon" title="Local folder">
          <FolderIcon />
        </span>
        <span>{localPath}</span>
      </p>
      <p className="path-row">
        <span className="path-icon git" title="Git remote">
          <GitIcon />
        </span>
        <span>{remoteUrl}</span>
      </p>
    </div>
  )
}

function LoadMore({ shown, total, onLoad }: { shown: number; total: number; onLoad: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const hasMore = shown < total

  useEffect(() => {
    const node = ref.current
    if (!node || !hasMore) return
    const root = findScrollParent(node)
    let scrolled = false
    const markScrolled = () => {
      scrolled = true
    }
    root?.addEventListener('scroll', markScrolled, { passive: true })
    const observer = new IntersectionObserver(
      (entries) => {
        if (!scrolled || !entries.some((entry) => entry.isIntersecting)) return
        scrolled = false
        onLoad()
      },
      { root, rootMargin: '160px' }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      root?.removeEventListener('scroll', markScrolled)
    }
  }, [hasMore, onLoad])

  if (total <= PAGE_SIZE) return null

  return (
    <div className="load-more" ref={ref}>
      <span>
        Showing {shown} of {total}
      </span>
      {hasMore ? (
        <button type="button" className="btn ghost" onClick={onLoad}>
          Load more
        </button>
      ) : (
        <span>End of the list</span>
      )}
    </div>
  )
}

function findScrollParent(node: HTMLElement): HTMLElement | null {
  let current = node.parentElement
  while (current) {
    const overflow = getComputedStyle(current).overflowY
    if (overflow === 'auto' || overflow === 'scroll') return current
    current = current.parentElement
  }
  return null
}

function DeploySwitch({ owner, repo }: { owner: string; repo: string }) {
  const [state, setState] = useState<'active' | 'disabled' | 'missing' | 'loading' | 'error'>('loading')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    window.gitflow
      .getDeployState(owner, repo)
      .then((next) => {
        if (!cancelled) setState(next)
      })
      .catch((loadError: unknown) => {
        if (cancelled) return
        const text = loadError instanceof Error ? loadError.message : 'FTP deploy status could not be read.'
        if (/token/i.test(text)) {
          setState('missing')
          return
        }
        setMessage(text)
        setState('error')
      })
    return () => {
      cancelled = true
    }
  }, [owner, repo])

  if (state === 'loading' || state === 'missing') return null

  const enabled = state === 'active'

  async function toggle() {
    setBusy(true)
    setMessage(null)
    try {
      const next = await window.gitflow.setDeployEnabled(owner, repo, !enabled)
      setState(next === 'missing' ? 'missing' : next)
    } catch (toggleError) {
      setMessage(toggleError instanceof Error ? toggleError.message : 'FTP deploy could not be changed.')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'error' && !message) return null

  return (
    <div className="deploy-toggle">
      {state === 'error' ? (
        <p className="hint">{message}</p>
      ) : (
        <>
          <span>FTP deploy</span>
          <button
            type="button"
            className={enabled ? 'switch on' : 'switch'}
            role="switch"
            aria-checked={enabled}
            aria-label="FTP deploy"
            disabled={busy}
            onClick={() => void toggle()}
          >
            <span className="switch-word">{enabled ? 'On' : 'Off'}</span>
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </button>
        </>
      )}
      {state !== 'error' && message ? <p className="hint">{message}</p> : null}
    </div>
  )
}

function triggerLabel(project: ProjectRecord): string {
  if (project.trigger === 'push') return 'Deploys on push to main'
  if (project.trigger === 'release') return 'Deploys on a new release from main'
  return 'No deploy recorded'
}

function FolderIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.5 6.75A2.75 2.75 0 0 1 6.25 4h3.1c.5 0 .97.2 1.32.55L12.2 6.1h5.55A2.75 2.75 0 0 1 20.5 8.85v8.4a2.75 2.75 0 0 1-2.75 2.75h-11A2.75 2.75 0 0 1 4 17.25V6.75h-.5Z"
      />
    </svg>
  )
}

function GitIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="6" cy="5.5" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="6" cy="18.5" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="18" cy="8.5" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M6 7.6v8.8M6 12.2h7.2A2.8 2.8 0 0 0 16 9.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}
