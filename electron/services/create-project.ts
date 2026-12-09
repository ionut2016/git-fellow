import { randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import type { CreateProjectInput, ProjectRecord } from '../../shared/types'
import { redact } from '../../shared/redact'
import { normalizePrivateKey, normalizeProjectInput } from '../../shared/validate'
import { createRepository, getAuthenticatedUser, setRepositorySecret } from './github'
import { gitVersion, publishRepository } from './git'
import { addProject } from './projects'
import { readSettings, readToken } from './settings'
import { loadWorkflow } from './templates'

export async function createProject(
  input: CreateProjectInput,
  onProgress: (step: string) => void
): Promise<ProjectRecord> {
  const normalized = normalizeProjectInput(input)
  let ftp = normalized.ftp
  if (ftp?.protocol === 'sftp' && ftp.keyPath) {
    ftp = { ...ftp, privateKey: await readPrivateKeyFile(ftp.keyPath) }
  }
  const settings = await readSettings()
  const token = readToken(settings)
  const secrets = [token, ftp?.password, ftp?.privateKey, ftp?.passphrase]

  let githubUrl = ''
  let projectDir = ''
  let wroteFiles = false

  try {
    onProgress('Checking Git and the GitHub token')
    if (!settings.gitName || !settings.gitEmail || !settings.projectsFolder || !token) {
      throw new Error('Save your Git settings before creating a project.')
    }
    const version = await gitVersion()
    if (!version) {
      throw new Error('Git is not available on this computer. Install Git, then try again.')
    }

    await getAuthenticatedUser(token)
    projectDir = resolve(settings.projectsFolder, normalized.name)
    await assertMissingOrEmpty(projectDir)

    onProgress('Creating the GitHub repository')
    const repo = await createRepository(token, {
      name: normalized.name,
      description: normalized.description,
      isPrivate: normalized.visibility === 'private'
    })
    githubUrl = repo.htmlUrl

    onProgress('Writing the project files')
    await mkdir(projectDir, { recursive: true })
    await writeFile(
      join(projectDir, 'README.md'),
      readmeFor(normalized.name, normalized.description, normalized.trigger, normalized.ftp?.protocol ?? null),
      'utf8'
    )
    await writeFile(join(projectDir, '.gitignore'), gitignore(), 'utf8')
    wroteFiles = true

    if (normalized.deployEnabled && ftp && normalized.trigger) {
      await mkdir(join(projectDir, '.github', 'workflows'), { recursive: true })
      await writeFile(
        join(projectDir, '.github', 'workflows', 'ftp-deploy.yml'),
        await loadWorkflow(normalized.trigger, ftp.protocol),
        'utf8'
      )
      onProgress('Storing this project’s connection details as GitHub Actions secrets')
      const secretPairs = connectionSecrets(ftp)
      for (const [name, value] of secretPairs) {
        await setRepositorySecret(token, repo.owner, repo.name, name, value)
      }
    }

    onProgress('Pushing main and creating the dev branch')
    await publishRepository({
      cwd: projectDir,
      gitName: settings.gitName,
      gitEmail: settings.gitEmail,
      owner: repo.owner,
      repo: repo.name,
      token
    })

    const record: ProjectRecord = {
      id: randomUUID(),
      name: repo.name,
      localPath: projectDir,
      githubUrl: repo.htmlUrl,
      owner: repo.owner,
      repo: repo.name,
      trigger: normalized.trigger,
      ftpHost: ftp?.host ?? null,
      ftpRemoteDir: ftp?.remoteDir ?? null,
      createdAt: new Date().toISOString()
    }
    await addProject(record)
    onProgress('Project ready')
    return record
  } catch (error) {
    let message = error instanceof Error ? error.message : 'The project could not be created.'
    if (/\.github\/workflows|workflow[`'"]?\s+scope/i.test(message)) {
      message += ' The personal access token needs the workflow scope to push the deploy file.'
    }
    const where = [
      githubUrl ? `GitHub repository: ${githubUrl}.` : '',
      wroteFiles ? `Local folder: ${projectDir}.` : ''
    ]
      .filter(Boolean)
      .join(' ')
    const suffix = where
      ? ` ${where} Git Fellow did not add this project to the saved list. Fix the problem, remove the partial repository if you want to retry the same name, and create it again.`
      : ''
    throw new Error(redact(`${message}${suffix}`, secrets))
  }
}

async function readPrivateKeyFile(filePath: string): Promise<string> {
  let raw: string
  try {
    raw = await readFile(filePath, 'utf8')
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') throw new Error('Git Fellow could not find that private key file.')
    if (code === 'EISDIR') throw new Error('Choose a private key file, not a folder.')
    throw new Error('Git Fellow could not read that private key file.')
  }
  if (raw.includes('\0')) throw new Error('That file is not a private key. It needs the BEGIN and END lines.')
  return normalizePrivateKey(raw)
}

async function assertMissingOrEmpty(dir: string): Promise<void> {
  try {
    const entries = await readdir(dir)
    if (entries.length > 0) {
      throw new Error(`A folder named ${dir} already exists and is not empty.`)
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return
    throw error
  }
}

function connectionSecrets(ftp: NonNullable<ReturnType<typeof normalizeProjectInput>['ftp']>): Array<[string, string]> {
  if (ftp.protocol === 'sftp') {
    const pairs: Array<[string, string]> = [
      ['SFTP_SERVER', ftp.host],
      ['SFTP_USERNAME', ftp.username],
      ['SFTP_PRIVATE_KEY', ftp.privateKey ?? ''],
      ['SFTP_REMOTE_DIR', ftp.remoteDir],
      ['SFTP_PORT', ftp.port]
    ]
    if (ftp.passphrase) pairs.push(['SFTP_KEY_PASSPHRASE', ftp.passphrase])
    return pairs
  }
  return [
    ['FTP_SERVER', ftp.host],
    ['FTP_USERNAME', ftp.username],
    ['FTP_PASSWORD', ftp.password ?? ''],
    ['FTP_REMOTE_DIR', ftp.remoteDir],
    ['FTP_PORT', ftp.port]
  ]
}

function readmeFor(name: string, description: string, trigger: 'push' | 'release' | null, protocol: 'ftp' | 'sftp' | null): string {
  const channel = protocol === 'sftp' ? 'SFTP' : 'FTP'
  const deploy =
    trigger === 'push'
      ? `Files deploy over ${channel} only when commits are pushed to \`main\`.`
      : trigger === 'release'
        ? `Files deploy over ${channel} only when a GitHub release is published from \`main\`.`
        : 'Deploy is turned off.'
  const about = description ? `\n${description}\n` : ''
  return `# ${name}
${about}
Created with Git Fellow.

Work on the \`dev\` branch. The default branch is \`main\`.

${deploy}
`
}

function gitignore(): string {
  return `.DS_Store
Thumbs.db
node_modules/
.env
*.log
`
}
