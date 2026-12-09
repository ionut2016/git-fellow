import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app } from 'electron'
import type { DeployProtocol, DeployTrigger } from '../../shared/types'

function templatesDir(): string {
  const candidates = [
    join(process.resourcesPath, 'templates'),
    join(app.getAppPath(), 'templates'),
    join(process.cwd(), 'templates')
  ]
  const found = candidates.find((dir) => existsSync(join(dir, 'workflows')))
  if (!found) throw new Error('The FTP workflow templates are missing from this Git Fellow install.')
  return found
}

export async function loadWorkflow(trigger: DeployTrigger, protocol: DeployProtocol): Promise<string> {
  const file =
    protocol === 'sftp'
      ? trigger === 'push'
        ? 'sftp-on-push.yml'
        : 'sftp-on-release.yml'
      : trigger === 'push'
        ? 'ftp-on-push.yml'
        : 'ftp-on-release.yml'
  return readFile(join(templatesDir(), 'workflows', file), 'utf8')
}
