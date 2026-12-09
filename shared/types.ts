export type DeployTrigger = 'push' | 'release'
export type DeployProtocol = 'ftp' | 'sftp'

export type PublicSettings = {
  gitName: string
  gitEmail: string
  githubUsername: string
  projectsFolder: string
  hasToken: boolean
}

export type SaveSettingsInput = {
  gitName: string
  gitEmail: string
  githubUsername: string
  projectsFolder: string
  token: string
}

export type SettingsCheck = {
  gitInstalled: boolean
  gitVersion: string | null
  tokenPresent: boolean
  tokenValid: boolean
  login: string | null
  tokenError: string | null
  encryptionAvailable: boolean
  usernameMatches: boolean | null
}

export type ProjectRecord = {
  id: string
  name: string
  localPath: string
  githubUrl: string
  owner: string
  repo: string
  trigger: DeployTrigger | null
  ftpHost: string | null
  ftpRemoteDir: string | null
  createdAt: string
}

export type DiscoveredRepo = {
  name: string
  localPath: string
  remoteUrl: string
  owner: string
  repo: string
}

export type DeployWorkflowState = 'active' | 'disabled' | 'missing'

export type CreateProjectInput = {
  name: string
  description: string
  visibility: 'public' | 'private'
  deployEnabled: boolean
  trigger: DeployTrigger
  protocol: DeployProtocol
  ftpHost: string
  ftpUsername: string
  ftpPassword: string
  ftpKeyPath: string
  ftpPassphrase: string
  ftpRemoteDir: string
}

export type GitFlowApi = {
  getSettings: () => Promise<PublicSettings>
  saveSettings: (input: SaveSettingsInput) => Promise<PublicSettings>
  checkSettings: () => Promise<SettingsCheck>
  pickFolder: () => Promise<string | null>
  pickKeyFile: () => Promise<string | null>
  listProjects: () => Promise<ProjectRecord[]>
  scanProjects: () => Promise<DiscoveredRepo[]>
  saveDiscovered: (localPath: string) => Promise<ProjectRecord>
  removeProject: (id: string) => Promise<void>
  openPath: (target: string) => Promise<void>
  openExternal: (url: string) => Promise<void>
  createProject: (input: CreateProjectInput) => Promise<ProjectRecord>
  getDeployState: (owner: string, repo: string) => Promise<DeployWorkflowState>
  setDeployEnabled: (owner: string, repo: string, enabled: boolean) => Promise<DeployWorkflowState>
  onCreateProgress: (callback: (step: string) => void) => () => void
}
