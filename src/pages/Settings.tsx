import { useEffect, useState, type FormEvent } from 'react'
import type { SettingsCheck } from '../../shared/types'

const TOKEN_URL =
  'https://github.com/settings/tokens/new?scopes=repo,workflow&description=Git%20Fellow'

type FormState = {
  gitName: string
  gitEmail: string
  githubUsername: string
  projectsFolder: string
  token: string
}

const emptyForm: FormState = {
  gitName: '',
  gitEmail: '',
  githubUsername: '',
  projectsFolder: '',
  token: ''
}

export function SettingsPage() {
  const [form, setForm] = useState<FormState>(emptyForm)
  const [hasToken, setHasToken] = useState(false)
  const [status, setStatus] = useState<SettingsCheck | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void load()
  }, [])

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const settings = await window.gitflow.getSettings()
      setForm({
        gitName: settings.gitName,
        gitEmail: settings.gitEmail,
        githubUsername: settings.githubUsername,
        projectsFolder: settings.projectsFolder,
        token: ''
      })
      setHasToken(settings.hasToken)
      setStatus(await window.gitflow.checkSettings())
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Settings could not be loaded.')
    } finally {
      setLoading(false)
    }
  }

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setSaved(false)
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function pickFolder() {
    const folder = await window.gitflow.pickFolder()
    if (folder) update('projectsFolder', folder)
  }

  async function onSave(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSaved(false)
    try {
      const settings = await window.gitflow.saveSettings(form)
      setHasToken(settings.hasToken)
      setForm((current) => ({ ...current, token: '' }))
      setStatus(await window.gitflow.checkSettings())
      setSaved(true)
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Settings could not be saved.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <p className="eyebrow">Identity · token · folder</p>
          <h2>Git settings</h2>
          <p className="lede">
            Name, email, token, and the folder where new projects are created. Nothing here is shared with other people.
          </p>
        </div>
      </header>

      <form className="card stack" onSubmit={onSave}>
        {error ? <div className="notice">{error}</div> : null}
        {saved ? <div className="notice good">Settings saved on this computer.</div> : null}

        <label>
          Git name
          <input
            value={form.gitName}
            autoComplete="name"
            disabled={loading || busy}
            onChange={(event) => update('gitName', event.target.value)}
          />
        </label>
        <label>
          Git email
          <input
            type="email"
            value={form.gitEmail}
            autoComplete="email"
            disabled={loading || busy}
            onChange={(event) => update('gitEmail', event.target.value)}
          />
        </label>
        <label>
          GitHub username
          <input
            value={form.githubUsername}
            autoComplete="username"
            spellCheck={false}
            disabled={loading || busy}
            onChange={(event) => update('githubUsername', event.target.value)}
          />
        </label>
        <label>
          Personal access token
          <input
            type="password"
            value={form.token}
            spellCheck={false}
            autoComplete="off"
            placeholder={hasToken ? 'Saved on this computer. Enter a new token to replace it.' : 'ghp_… or github_pat_…'}
            disabled={loading || busy}
            onChange={(event) => update('token', event.target.value)}
          />
        </label>
        <p className="hint">
          Use a classic token with the <strong>repo</strong> and <strong>workflow</strong> scopes.{' '}
          <button type="button" className="btn link" onClick={() => void window.gitflow.openExternal(TOKEN_URL)}>
            Create one on GitHub
          </button>
        </p>
        <label>
          Local projects folder
          <span className="row">
            <input
              value={form.projectsFolder}
              spellCheck={false}
              disabled={loading || busy}
              onChange={(event) => update('projectsFolder', event.target.value)}
            />
            <button type="button" className="btn" disabled={loading || busy} onClick={() => void pickFolder()}>
              Browse
            </button>
          </span>
        </label>
        <div className="actions">
          <button className="btn primary" type="submit" disabled={loading || busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </button>
        </div>
        <Status status={status} />
      </form>
    </section>
  )
}

function Status({ status }: { status: SettingsCheck | null }) {
  if (!status) return null
  const usernameNote =
    status.tokenValid && status.login && status.usernameMatches === false
      ? `This token belongs to ${status.login}. New repositories are created on that account.`
      : null

  return (
    <div className="status-list">
      <div className={status.gitInstalled ? 'pill good' : 'pill bad'}>
        <span>Git</span>
        <span>{status.gitInstalled ? status.gitVersion : 'Not found. Install Git and reopen Git Fellow.'}</span>
      </div>
      <div className={status.encryptionAvailable ? 'pill good' : 'pill bad'}>
        <span>Credential storage</span>
        <span>{status.encryptionAvailable ? 'Available on this computer' : 'Unavailable, so a token cannot be saved'}</span>
      </div>
      <div className={status.tokenValid ? 'pill good' : status.tokenPresent ? 'pill bad' : 'pill warn'}>
        <span>GitHub</span>
        <span>
          {status.tokenValid
            ? `Connected as ${status.login}`
            : status.tokenError}
        </span>
      </div>
      {usernameNote ? <div className="pill warn">{usernameNote}</div> : null}
    </div>
  )
}
