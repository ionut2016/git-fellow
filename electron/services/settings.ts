import { app, safeStorage } from 'electron'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { PublicSettings, SaveSettingsInput } from '../../shared/types'
import { validateSettingsInput } from '../../shared/validate'

type StoredSettings = {
  gitName: string
  gitEmail: string
  githubUsername: string
  projectsFolder: string
  tokenEncrypted: string | null
}

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json')
}

export function defaultProjectsFolder(): string {
  return join(app.getPath('documents'), 'GitHub')
}

function emptySettings(): StoredSettings {
  return {
    gitName: '',
    gitEmail: '',
    githubUsername: '',
    projectsFolder: defaultProjectsFolder(),
    tokenEncrypted: null
  }
}

export async function readSettings(): Promise<StoredSettings> {
  try {
    const raw = await readFile(settingsPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<StoredSettings>
    return {
      gitName: typeof parsed.gitName === 'string' ? parsed.gitName : '',
      gitEmail: typeof parsed.gitEmail === 'string' ? parsed.gitEmail : '',
      githubUsername: typeof parsed.githubUsername === 'string' ? parsed.githubUsername : '',
      projectsFolder:
        typeof parsed.projectsFolder === 'string' && parsed.projectsFolder.trim()
          ? parsed.projectsFolder
          : defaultProjectsFolder(),
      tokenEncrypted: typeof parsed.tokenEncrypted === 'string' ? parsed.tokenEncrypted : null
    }
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') return emptySettings()
    if (error instanceof SyntaxError) {
      throw new Error('Git settings on this computer could not be read. The settings file is not valid JSON.')
    }
    throw error
  }
}

export function toPublicSettings(stored: StoredSettings): PublicSettings {
  return {
    gitName: stored.gitName,
    gitEmail: stored.gitEmail,
    githubUsername: stored.githubUsername,
    projectsFolder: stored.projectsFolder,
    hasToken: Boolean(stored.tokenEncrypted)
  }
}

export function readToken(stored: StoredSettings): string | null {
  if (!stored.tokenEncrypted) return null
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error('This computer cannot unlock saved credentials, so the GitHub token cannot be read.')
  }
  return safeStorage.decryptString(Buffer.from(stored.tokenEncrypted, 'base64'))
}

export async function saveSettings(input: SaveSettingsInput): Promise<PublicSettings> {
  const current = await readSettings()
  validateSettingsInput(input, Boolean(current.tokenEncrypted))

  let tokenEncrypted = current.tokenEncrypted
  const nextToken = input.token.trim()
  if (nextToken) {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('This computer cannot encrypt credentials. The GitHub token was not saved.')
    }
    tokenEncrypted = safeStorage.encryptString(nextToken).toString('base64')
  }

  const next: StoredSettings = {
    gitName: input.gitName.trim(),
    gitEmail: input.gitEmail.trim(),
    githubUsername: input.githubUsername.trim(),
    projectsFolder: input.projectsFolder.trim(),
    tokenEncrypted
  }

  await mkdir(app.getPath('userData'), { recursive: true })
  await writeFile(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
  return toPublicSettings(next)
}
