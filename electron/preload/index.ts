import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { CreateProjectInput, GitFlowApi, SaveSettingsInput } from '../../shared/types'

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  try {
    return await ipcRenderer.invoke(channel, ...args)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong.'
    const cleaned = message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
    throw new Error(cleaned)
  }
}

const api: GitFlowApi = {
  getSettings: () => invoke('settings:get'),
  saveSettings: (input: SaveSettingsInput) => invoke('settings:save', input),
  checkSettings: () => invoke('settings:check'),
  pickFolder: () => invoke('settings:pickFolder'),
  pickKeyFile: () => invoke('projects:pickKey'),
  listProjects: () => invoke('projects:list'),
  scanProjects: () => invoke('projects:scan'),
  saveDiscovered: (localPath: string) => invoke('projects:saveExisting', localPath),
  removeProject: (id: string) => invoke('projects:remove', id),
  openPath: (target: string) => invoke('projects:open', target),
  openExternal: (url: string) => invoke('links:open', url),
  createProject: (input: CreateProjectInput) => invoke('projects:create', input),
  getDeployState: (owner: string, repo: string) => invoke('deploy:get', owner, repo),
  setDeployEnabled: (owner: string, repo: string, enabled: boolean) => invoke('deploy:set', owner, repo, enabled),
  onCreateProgress: (callback) => {
    const listener = (_event: IpcRendererEvent, step: string) => callback(step)
    ipcRenderer.on('projects:progress', listener)
    return () => ipcRenderer.removeListener('projects:progress', listener)
  }
}

contextBridge.exposeInMainWorld('gitflow', api)
