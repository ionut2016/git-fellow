import { useEffect, useState, type FormEvent } from 'react'
import type { CreateProjectInput, DeployProtocol, DeployTrigger } from '../../shared/types'

const emptyForm: CreateProjectInput = {
  name: '',
  description: '',
  visibility: 'private',
  deployEnabled: true,
  trigger: 'push',
  protocol: 'ftp',
  ftpHost: '',
  ftpUsername: '',
  ftpPassword: '',
  ftpKeyPath: '',
  ftpPassphrase: '',
  ftpRemoteDir: ''
}

type Props = {
  onCancel: () => void
  onCreated: () => void
  onLock: (locked: boolean) => void
}

export function NewProject({ onCancel, onCreated, onLock }: Props) {
  const [form, setForm] = useState<CreateProjectInput>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    return window.gitflow.onCreateProgress(setProgress)
  }, [])

  useEffect(() => {
    onLock(busy)
  }, [busy, onLock])

  function update<K extends keyof CreateProjectInput>(key: K, value: CreateProjectInput[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function pickKey() {
    const file = await window.gitflow.pickKeyFile()
    if (file) update('ftpKeyPath', file)
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setProgress('Starting')
    try {
      await window.gitflow.createProject(form)
      onCreated()
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The project could not be created.')
      setProgress('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section>
      <header className="form-head page-head">
        <div>
          <p className="eyebrow">Folder · GitHub · main + dev</p>
          <h2>New project</h2>
          <p className="lede">
            Git Fellow creates the local folder, the GitHub repository, and a dev branch. FTP deploy can be turned on for the project.
          </p>
        </div>
        <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>
          Back
        </button>
      </header>

      <form className="card stack" onSubmit={onSubmit}>
        {error ? <div className="notice">{error}</div> : null}
        <label>
          Repository name
          <input
            value={form.name}
            required
            spellCheck={false}
            disabled={busy}
            placeholder="my-project"
            onChange={(event) => update('name', event.target.value)}
          />
        </label>
        <div className="visibility-row">
          <div className="visibility-copy">
            <strong>Visibility</strong>
            <span>
              {form.visibility === 'private'
                ? 'Only people you invite can see it.'
                : 'Anyone can see the repository.'}
            </span>
          </div>
          <button
            type="button"
            className={form.visibility === 'public' ? 'switch on' : 'switch'}
            role="switch"
            aria-checked={form.visibility === 'public'}
            aria-label="Repository visibility"
            disabled={busy}
            onClick={() => update('visibility', form.visibility === 'private' ? 'public' : 'private')}
          >
            <span className="switch-word">{form.visibility === 'private' ? 'Private' : 'Public'}</span>
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </button>
        </div>
        <label>
          Description
          <textarea
            value={form.description}
            disabled={busy}
            maxLength={350}
            onChange={(event) => update('description', event.target.value)}
          />
        </label>

        <div className="visibility-row">
          <div className="visibility-copy">
            <strong>FTP deploy</strong>
            <span>
              {form.deployEnabled
                ? 'On. This project uploads using the connection below.'
                : 'Off. Git Fellow will not add a deploy workflow.'}
            </span>
          </div>
          <button
            type="button"
            className={form.deployEnabled ? 'switch on' : 'switch'}
            role="switch"
            aria-checked={form.deployEnabled}
            aria-label="FTP deploy"
            disabled={busy}
            onClick={() => update('deployEnabled', !form.deployEnabled)}
          >
            <span className="switch-word">{form.deployEnabled ? 'On' : 'Off'}</span>
            <span className="switch-track" aria-hidden="true">
              <span className="switch-knob" />
            </span>
          </button>
        </div>

        {form.deployEnabled ? (
        <>
        <div className="form-section">
          <h3>When should this project deploy?</h3>
          <div className="deploy-options" role="radiogroup" aria-label="When should this project deploy?">
            <DeployOption
              selected={form.trigger === 'push'}
              title="Push to main"
              detail="Uploads only after a push to the main branch."
              disabled={busy}
              onClick={() => update('trigger', 'push' satisfies DeployTrigger)}
            />
            <DeployOption
              selected={form.trigger === 'release'}
              title="New release from main"
              detail="Uploads only when a GitHub release is published from main."
              disabled={busy}
              onClick={() => update('trigger', 'release' satisfies DeployTrigger)}
            />
          </div>
        </div>

        <div className="form-section">
          <h3>Connection</h3>
          <div className="deploy-options" role="radiogroup" aria-label="How should this project connect?">
            <DeployOption
              selected={form.protocol === 'ftp'}
              title="FTP with a password"
              detail="Username and password. Port 21 unless the host includes one."
              disabled={busy}
              onClick={() => update('protocol', 'ftp' satisfies DeployProtocol)}
            />
            <DeployOption
              selected={form.protocol === 'sftp'}
              title="SFTP with a private key"
              detail="Username and a private key. Port 22 unless the host includes one."
              disabled={busy}
              onClick={() => update('protocol', 'sftp' satisfies DeployProtocol)}
            />
          </div>
          <p className="hint">
            {form.protocol === 'sftp'
              ? 'Git Fellow reads the private key from a file on this computer and stores it only as a secret on the repository. It does not keep the key. The remote folder must already exist.'
              : 'These details are stored only as secrets on this repository. Git Fellow does not keep the password.'}
          </p>
          <div className="form-grid">
            <label>
              Host
              <input
                value={form.ftpHost}
                required
                disabled={busy}
                placeholder={form.protocol === 'sftp' ? 'sftp.example.com' : 'ftp.example.com'}
                spellCheck={false}
                onChange={(event) => update('ftpHost', event.target.value)}
              />
            </label>
            <label>
              Username
              <input
                value={form.ftpUsername}
                required
                disabled={busy}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => update('ftpUsername', event.target.value)}
              />
            </label>
            {form.protocol === 'ftp' ? (
              <label>
                FTP password
                <input
                  type="password"
                  value={form.ftpPassword}
                  required
                  disabled={busy}
                  autoComplete="new-password"
                  onChange={(event) => update('ftpPassword', event.target.value)}
                />
              </label>
            ) : (
              <>
                <label className="span-2">
                  Private key file
                  <span className="row">
                    <input
                      value={form.ftpKeyPath}
                      required
                      disabled={busy}
                      spellCheck={false}
                      placeholder=".ssh/id_ed25519"
                      onChange={(event) => update('ftpKeyPath', event.target.value)}
                    />
                    <button type="button" className="btn" disabled={busy} onClick={() => void pickKey()}>
                      Browse
                    </button>
                  </span>
                </label>
                <label>
                  Key passphrase
                  <input
                    type="password"
                    value={form.ftpPassphrase}
                    disabled={busy}
                    autoComplete="new-password"
                    placeholder="Leave empty if the key has none"
                    onChange={(event) => update('ftpPassphrase', event.target.value)}
                  />
                </label>
              </>
            )}
            <label>
              Remote directory
              <input
                value={form.ftpRemoteDir}
                required
                disabled={busy}
                placeholder="/public_html/"
                spellCheck={false}
                onChange={(event) => update('ftpRemoteDir', event.target.value)}
              />
            </label>
          </div>
        </div>
        </>
        ) : null}

        <div className="actions">
          <button className="btn primary" type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create project'}
          </button>
        </div>
        <p className="progress">{progress}</p>
      </form>
    </section>
  )
}

function DeployOption(props: {
  selected: boolean
  title: string
  detail: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={props.selected}
      className={props.selected ? 'deploy-option selected' : 'deploy-option'}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      <span className="radio" aria-hidden="true" />
      <strong>{props.title}</strong>
      <span>{props.detail}</span>
    </button>
  )
}
