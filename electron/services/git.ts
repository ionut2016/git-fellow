import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { simpleGit } from 'simple-git'

const execFileAsync = promisify(execFile)

export async function gitVersion(): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync('git', ['--version'], {
      timeout: 10_000,
      windowsHide: true
    })
    return stdout.trim() || null
  } catch {
    return null
  }
}

export async function publishRepository(input: {
  cwd: string
  gitName: string
  gitEmail: string
  owner: string
  repo: string
  token: string
}): Promise<void> {
  const git = simpleGit({ baseDir: input.cwd })
  try {
    await git.raw(['init', '-b', 'main'])
  } catch {
    await git.init()
    await git.raw(['checkout', '-B', 'main'])
  }
  await git.addConfig('user.name', input.gitName)
  await git.addConfig('user.email', input.gitEmail)
  await git.add(['-A'])
  await git.commit('Initial commit')
  await git.addRemote('origin', `https://github.com/${input.owner}/${input.repo}.git`)
  await pushBranch(input.cwd, input.token, 'main')
  await git.checkoutLocalBranch('dev')
  await pushBranch(input.cwd, input.token, 'dev')
}

async function pushBranch(cwd: string, token: string, branch: string): Promise<void> {
  const git = simpleGit({ baseDir: cwd })
  await git.raw([
    '-c',
    `http.extraheader=AUTHORIZATION: bearer ${token}`,
    'push',
    '-u',
    'origin',
    branch
  ])
}

export async function readOrigin(cwd: string): Promise<string> {
  try {
    const git = simpleGit({ baseDir: cwd })
    const url = (await git.remote(['get-url', 'origin']))?.trim() ?? ''
    return url
  } catch {
    return ''
  }
}
