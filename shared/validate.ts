import type { CreateProjectInput, DeployProtocol, DeployTrigger, SaveSettingsInput } from './types'

function isAbsolutePath(value: string): boolean {
  return value.startsWith('/') || value.startsWith('\\\\') || /^[A-Za-z]:[\\/]/.test(value)
}

const RESERVED_WINDOWS_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9'
])

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

export function validateSettingsInput(input: SaveSettingsInput, hasExistingToken: boolean): void {
  const gitName = input.gitName.trim()
  const gitEmail = input.gitEmail.trim()
  const projectsFolder = input.projectsFolder.trim()
  if (!gitName || /[\r\n]/.test(gitName)) {
    throw new Error('Enter the name Git should record on new commits.')
  }
  if (!isEmail(gitEmail) || /[\r\n]/.test(gitEmail)) {
    throw new Error('Enter a valid Git email address.')
  }
  if (!projectsFolder || !isAbsolutePath(projectsFolder)) {
    throw new Error('Choose a full path for the local projects folder.')
  }
  if (/[\r\n]/.test(input.githubUsername)) {
    throw new Error('GitHub username cannot contain a line break.')
  }
  if (!input.token.trim() && !hasExistingToken) {
    throw new Error('Enter a GitHub personal access token. It needs the repo and workflow scopes.')
  }
  if (/\s/.test(input.token.trim())) {
    throw new Error('The GitHub token cannot contain spaces.')
  }
}

export function validateRepoName(name: string): string {
  const trimmed = name.trim()
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(trimmed) || trimmed.startsWith('.') || trimmed.endsWith('.')) {
    throw new Error(
      'Use a repository name of letters, numbers, dots, hyphens, or underscores. It cannot start or end with a dot.'
    )
  }
  if (RESERVED_WINDOWS_NAMES.has(trimmed.toLowerCase())) {
    throw new Error('That folder name is reserved on Windows. Choose a different repository name.')
  }
  return trimmed
}

export type NormalizedFtp = {
  protocol: DeployProtocol
  host: string
  port: string
  username: string
  password: string | null
  keyPath: string | null
  privateKey: string | null
  passphrase: string | null
  remoteDir: string
}

export function normalizeProjectInput(input: CreateProjectInput): {
  name: string
  description: string
  visibility: 'public' | 'private'
  deployEnabled: boolean
  trigger: DeployTrigger | null
  ftp: NormalizedFtp | null
} {
  const name = validateRepoName(input.name)
  const description = input.description.replace(/\s+/g, ' ').trim()
  if (description.length > 350) {
    throw new Error('The description must be 350 characters or fewer.')
  }
  if (input.visibility !== 'public' && input.visibility !== 'private') {
    throw new Error('Choose public or private for the repository.')
  }
  if (input.deployEnabled !== true && input.deployEnabled !== false) {
    throw new Error('Choose whether FTP deploy is on for this project.')
  }
  if (!input.deployEnabled) {
    return {
      name,
      description,
      visibility: input.visibility,
      deployEnabled: false,
      trigger: null,
      ftp: null
    }
  }
  if (input.trigger !== 'push' && input.trigger !== 'release') {
    throw new Error('Choose when this project should deploy.')
  }

  if (input.protocol !== 'ftp' && input.protocol !== 'sftp') {
    throw new Error('Choose FTP with a password or SFTP with a private key.')
  }

  let host = input.ftpHost.trim().replace(/^(ftp|ftps|sftp|ssh):\/\//i, '')
  host = host.split('/')[0] ?? ''
  let port = input.protocol === 'sftp' ? '22' : '21'
  const portMatch = host.match(/^(.*):(\d+)$/)
  if (portMatch?.[1] && portMatch[2]) {
    host = portMatch[1]
    port = portMatch[2]
  }
  if (!host || /\s/.test(host)) {
    throw new Error(
      input.protocol === 'sftp'
        ? 'Enter the SFTP host, such as sftp.example.com.'
        : 'Enter the FTP host, such as ftp.example.com.'
    )
  }

  const username = input.ftpUsername.trim()
  if (!username || /[\r\n]/.test(username)) {
    throw new Error('Enter the username for this project.')
  }

  let password: string | null = null
  let privateKey: string | null = null
  let passphrase: string | null = null
  if (input.protocol === 'ftp') {
    if (!input.ftpPassword) {
      throw new Error('Enter the FTP password for this project.')
    }
    if (/[\r\n]/.test(input.ftpPassword)) {
      throw new Error('The FTP password cannot contain a line break.')
    }
    password = input.ftpPassword
  } else {
    const keyPath = input.ftpKeyPath.trim()
    if (!keyPath) throw new Error('Choose the private key file for this project.')
    if (/[\r\n]/.test(keyPath)) throw new Error('The private key path cannot contain a line break.')
    privateKey = null
    const typedPassphrase = input.ftpPassphrase ?? ''
    if (/[\r\n]/.test(typedPassphrase)) {
      throw new Error('The key passphrase cannot contain a line break.')
    }
    passphrase = typedPassphrase ? typedPassphrase : null
  }

  let remoteDir = input.ftpRemoteDir.trim().replace(/\\/g, '/')
  if (!remoteDir || /[\r\n]/.test(remoteDir)) {
    throw new Error('Enter the remote directory for this project, such as /public_html/.')
  }
  if (!remoteDir.endsWith('/')) remoteDir += '/'

  return {
    name,
    description,
    visibility: input.visibility,
    deployEnabled: true,
    trigger: input.trigger,
    ftp: {
      protocol: input.protocol,
      host,
      port,
      username,
      password,
      keyPath: input.protocol === 'sftp' ? input.ftpKeyPath.trim() : null,
      privateKey,
      passphrase,
      remoteDir
    }
  }
}

export function normalizePrivateKey(value: string): string {
  const key = value.replace(/\r\n/g, '\n').trim()
  if (!key) throw new Error('That private key file is empty.')
  if (key.length > 48_000) throw new Error('That private key is too large to store as a GitHub secret.')
  if (!/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(key) || !/-----END [A-Z0-9 ]*PRIVATE KEY-----/.test(key)) {
    throw new Error('That file is not a private key. It needs the BEGIN and END lines.')
  }
  return `${key}\n`
}
