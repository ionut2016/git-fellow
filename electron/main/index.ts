import { app, BrowserWindow, dialog, ipcMain, safeStorage, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { CreateProjectInput, SaveSettingsInput } from '../../shared/types'
import { createProject } from '../services/create-project'
import { gitVersion } from '../services/git'
import { getAuthenticatedUser, getDeployWorkflowState, setDeployWorkflowEnabled } from '../services/github'
import { listProjects, removeProject, saveDiscovered, scanProjects } from '../services/projects'
import { readSettings, readToken, saveSettings, toPublicSettings } from '../services/settings'

app.setName('Git Fellow')
if (process.platform === 'win32') app.setAppUserModelId('com.gitfellow.app')

let mainWindow: BrowserWindow | null = null

function appIconPath(): string | undefined {
  const candidates = [
    join(process.resourcesPath, 'icon.png'),
    join(process.cwd(), 'build', 'icon.png'),
    join(__dirname, '../../build/icon.png')
  ]
  return candidates.find((candidate) => existsSync(candidate))
}

function createWindow(): void {
  const icon = appIconPath()
  mainWindow = new BrowserWindow({
    width: 1120,
    height: 780,
    minWidth: 920,
    minHeight: 640,
    title: 'Git Fellow',
    backgroundColor: '#f6f6fa',
    ...(icon ? { icon } : {}),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env.ELECTRON_RENDERER_URL
    if (devUrl && url.startsWith(devUrl)) return
    if (url.startsWith('file:')) return
    event.preventDefault()
  })

  const devUrl = process.env.ELECTRON_RENDERER_URL
  if (devUrl) {
    void mainWindow.loadURL(devUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle('settings:get', async () => toPublicSettings(await readSettings()))

  ipcMain.handle('settings:save', async (_event, input: SaveSettingsInput) => saveSettings(input))

  ipcMain.handle('settings:check', async () => {
    const stored = await readSettings()
    const version = await gitVersion()
    const encryptionAvailable = safeStorage.isEncryptionAvailable()
    const result = {
      gitInstalled: Boolean(version),
      gitVersion: version,
      tokenPresent: Boolean(stored.tokenEncrypted),
      tokenValid: false,
      login: null as string | null,
      tokenError: null as string | null,
      encryptionAvailable,
      usernameMatches: null as boolean | null
    }
    if (!stored.tokenEncrypted) {
      result.tokenError = 'Add a personal access token to connect GitHub.'
      return result
    }
    try {
      const token = readToken(stored)
      if (!token) {
        result.tokenError = 'Add a personal access token to connect GitHub.'
        return result
      }
      const user = await getAuthenticatedUser(token)
      result.tokenValid = true
      result.login = user.login
      result.usernameMatches =
        stored.githubUsername.length === 0 ||
        stored.githubUsername.toLowerCase() === user.login.toLowerCase()
    } catch (error) {
      result.tokenError = error instanceof Error ? error.message : 'The token could not be checked.'
    }
    return result
  })

  ipcMain.handle('settings:pickFolder', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose the folder for Git Fellow projects',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('projects:pickKey', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Choose the SFTP private key',
      properties: ['openFile'],
      filters: [
        { name: 'Private keys', extensions: ['pem', 'key'] },
        { name: 'All files', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePaths[0]) return null
    return result.filePaths[0]
  })

  ipcMain.handle('projects:list', async () => listProjects())

  ipcMain.handle('projects:scan', async () => {
    const settings = await readSettings()
    return scanProjects(settings.projectsFolder)
  })

  ipcMain.handle('projects:saveExisting', async (_event, localPath: string) => {
    if (typeof localPath !== 'string' || !localPath.trim()) {
      throw new Error('Choose a project folder to save.')
    }
    return saveDiscovered(localPath)
  })

  ipcMain.handle('projects:remove', async (_event, id: string) => {
    if (typeof id !== 'string' || !id) throw new Error('Choose a project to remove from the list.')
    await removeProject(id)
  })

  ipcMain.handle('projects:open', async (_event, target: string) => {
    if (typeof target !== 'string' || !target.trim()) throw new Error('That folder path is missing.')
    const error = await shell.openPath(target)
    if (error) throw new Error(error)
  })

  ipcMain.handle('links:open', async (_event, url: string) => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      throw new Error('That link is not valid.')
    }
    const allowedHosts = new Set(['github.com', 'emotionstudios.net', 'www.emotionstudios.net'])
    if (parsed.protocol !== 'https:' || !allowedHosts.has(parsed.hostname)) {
      throw new Error('Git Fellow only opens GitHub and emotionstudios.net links.')
    }
    await shell.openExternal(parsed.toString())
  })

  ipcMain.handle('deploy:get', async (_event, owner: string, repo: string) => {
    if (!owner || !repo) return 'missing' as const
    const token = readToken(await readSettings())
    if (!token) throw new Error('Save a GitHub token in Git settings before changing FTP deploy.')
    return getDeployWorkflowState(token, owner, repo)
  })

  ipcMain.handle('deploy:set', async (_event, owner: string, repo: string, enabled: boolean) => {
    if (!owner || !repo) throw new Error('This project has no GitHub repository.')
    if (enabled !== true && enabled !== false) throw new Error('Choose on or off for FTP deploy.')
    const token = readToken(await readSettings())
    if (!token) throw new Error('Save a GitHub token in Git settings before changing FTP deploy.')
    return setDeployWorkflowEnabled(token, owner, repo, enabled)
  })

  ipcMain.handle('projects:create', async (event, input: CreateProjectInput) => {
    return createProject(input, (step) => {
      if (!event.sender.isDestroyed()) event.sender.send('projects:progress', step)
    })
  })
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') {
    const icon = appIconPath()
    app.setAboutPanelOptions({
      applicationName: 'Git Fellow',
      applicationVersion: app.getVersion(),
      ...(icon ? { iconPath: icon } : {})
    })
  }
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
