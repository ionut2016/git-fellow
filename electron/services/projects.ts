import { randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { app } from 'electron'
import type { DiscoveredRepo, ProjectRecord } from '../../shared/types'
import { readOrigin } from './git'

type ProjectFile = {
  projects: ProjectRecord[]
}

function storePath(): string {
  return join(app.getPath('userData'), 'projects.json')
}

function pathKey(value: string): string {
  const resolved = resolve(value)
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved
}

export function parseGitHubRemote(url: string): { owner: string; repo: string; githubUrl: string } | null {
  const trimmed = url.trim()
  if (!trimmed) return null
  const match = trimmed.replace(/\.git$/i, '').match(/github\.com[:/]([^/\s]+)\/([^/\s]+)$/i)
  if (!match?.[1] || !match[2]) return null
  return {
    owner: match[1],
    repo: match[2],
    githubUrl: `https://github.com/${match[1]}/${match[2]}`
  }
}

export async function listProjects(): Promise<ProjectRecord[]> {
  try {
    const raw = await readFile(storePath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<ProjectFile>
    const projects = Array.isArray(parsed.projects) ? parsed.projects : []
    return projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    if (error instanceof SyntaxError) {
      throw new Error('The saved project list could not be read.')
    }
    throw error
  }
}

async function writeProjects(projects: ProjectRecord[]): Promise<void> {
  await mkdir(app.getPath('userData'), { recursive: true })
  const file: ProjectFile = { projects }
  await writeFile(storePath(), JSON.stringify(file, null, 2), 'utf8')
}

export async function addProject(project: ProjectRecord): Promise<void> {
  const projects = await listProjects()
  projects.push(project)
  await writeProjects(projects)
}

export async function removeProject(id: string): Promise<void> {
  const projects = await listProjects()
  await writeProjects(projects.filter((project) => project.id !== id))
}

export async function scanProjects(folder: string): Promise<DiscoveredRepo[]> {
  let entries
  try {
    entries = await readdir(folder, { withFileTypes: true })
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }

  const saved = new Set((await listProjects()).map((project) => pathKey(project.localPath)))
  const discovered: DiscoveredRepo[] = []

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const localPath = join(folder, entry.name)
    if (saved.has(pathKey(localPath))) continue
    try {
      const gitDir = await stat(join(localPath, '.git'))
      if (!gitDir.isDirectory()) continue
    } catch {
      continue
    }
    const remoteUrl = await readOrigin(localPath)
    const parsed = parseGitHubRemote(remoteUrl)
    discovered.push({
      name: entry.name,
      localPath,
      remoteUrl,
      owner: parsed?.owner ?? '',
      repo: parsed?.repo ?? ''
    })
  }

  discovered.sort((a, b) => a.name.localeCompare(b.name))
  return discovered
}

export async function saveDiscovered(localPath: string): Promise<ProjectRecord> {
  const projects = await listProjects()
  const existing = projects.find((project) => pathKey(project.localPath) === pathKey(localPath))
  if (existing) return existing

  let gitDir
  try {
    gitDir = await stat(join(localPath, '.git'))
  } catch {
    throw new Error('That folder is not a Git repository.')
  }
  if (!gitDir.isDirectory()) throw new Error('That folder is not a Git repository.')

  const remoteUrl = await readOrigin(localPath)
  const parsed = parseGitHubRemote(remoteUrl)
  const record: ProjectRecord = {
    id: randomUUID(),
    name: parsed?.repo || localPath.split(/[/\\]/).filter(Boolean).pop() || 'project',
    localPath: resolve(localPath),
    githubUrl: parsed?.githubUrl ?? '',
    owner: parsed?.owner ?? '',
    repo: parsed?.repo ?? '',
    trigger: null,
    ftpHost: null,
    ftpRemoteDir: null,
    createdAt: new Date().toISOString()
  }
  projects.push(record)
  await writeProjects(projects)
  return record
}
