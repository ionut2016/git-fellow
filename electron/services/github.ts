import nacl from 'tweetnacl'
import sealedbox from 'tweetnacl-sealedbox-js'

const API = 'https://api.github.com'

export class GitHubRequestError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type RepoCreated = {
  name: string
  htmlUrl: string
  owner: string
}

async function request(token: string, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'User-Agent': 'Git-Fellow',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers
    },
    signal: AbortSignal.timeout(30_000)
  })
}

async function errorFrom(response: Response, fallback: string): Promise<GitHubRequestError> {
  let message = fallback
  try {
    const body = (await response.json()) as { message?: string; errors?: Array<{ message?: string }> }
    const details = (body.errors ?? []).map((item) => item.message).filter((item): item is string => Boolean(item))
    if (body.message && details.length > 0) message = `${body.message} ${details.join(' ')}`
    else if (body.message) message = body.message
  } catch {
    // The body was not JSON.
  }
  if (response.status === 401) {
    message = 'GitHub rejected the token. Use a personal access token with the repo and workflow scopes.'
  }
  return new GitHubRequestError(message, response.status)
}

export async function getAuthenticatedUser(token: string): Promise<{ login: string }> {
  const response = await request(token, '/user')
  if (!response.ok) throw await errorFrom(response, 'GitHub could not be reached with this token.')
  const body = (await response.json()) as { login?: string }
  if (!body.login) throw new Error('GitHub did not return an account name for this token.')
  return { login: body.login }
}

export async function createRepository(
  token: string,
  input: { name: string; description: string; isPrivate: boolean }
): Promise<RepoCreated> {
  const response = await request(token, '/user/repos', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name,
      description: input.description,
      private: input.isPrivate,
      auto_init: false,
      has_issues: true,
      has_projects: false,
      has_wiki: false
    })
  })
  if (!response.ok) throw await errorFrom(response, 'GitHub could not create the repository.')
  const body = (await response.json()) as {
    name?: string
    html_url?: string
    owner?: { login?: string }
  }
  if (!body.name || !body.html_url || !body.owner?.login) {
    throw new Error('GitHub created a repository but did not return its address.')
  }
  return { name: body.name, htmlUrl: body.html_url, owner: body.owner.login }
}

function encryptSecret(value: string, publicKeyBase64: string): string {
  const seal = typeof sealedbox.seal === 'function' ? sealedbox.seal : sealedbox.default?.seal
  if (!seal) throw new Error('FTP secret encryption is unavailable in this build of Git Fellow.')
  const publicKey = new Uint8Array(Buffer.from(publicKeyBase64, 'base64'))
  if (publicKey.length !== nacl.box.publicKeyLength) {
    throw new Error('GitHub returned an unexpected secrets key.')
  }
  const message = new Uint8Array(Buffer.from(value, 'utf8'))
  const encrypted = seal(message, publicKey)
  return Buffer.from(encrypted).toString('base64')
}

export async function setRepositorySecret(
  token: string,
  owner: string,
  repo: string,
  name: string,
  value: string
): Promise<void> {
  const keyResponse = await request(token, `/repos/${owner}/${repo}/actions/secrets/public-key`)
  if (!keyResponse.ok) {
    throw await errorFrom(keyResponse, 'GitHub could not provide a key for Actions secrets.')
  }
  const key = (await keyResponse.json()) as { key?: string; key_id?: string }
  if (!key.key || !key.key_id) throw new Error('GitHub did not return a secrets key.')

  const put = await request(token, `/repos/${owner}/${repo}/actions/secrets/${encodeURIComponent(name)}`, {
    method: 'PUT',
    body: JSON.stringify({
      encrypted_value: encryptSecret(value, key.key),
      key_id: key.key_id
    })
  })
  if (put.status !== 201 && put.status !== 204) {
    throw await errorFrom(put, `GitHub could not store the ${name} secret.`)
  }
}

const DEPLOY_WORKFLOW = 'ftp-deploy.yml'

export async function getDeployWorkflowState(
  token: string,
  owner: string,
  repo: string
): Promise<'active' | 'disabled' | 'missing'> {
  const response = await request(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${DEPLOY_WORKFLOW}`
  )
  if (response.status === 404) return 'missing'
  if (!response.ok) throw await errorFrom(response, 'GitHub could not read the FTP deploy workflow.')
  const body = (await response.json()) as { state?: string }
  return body.state === 'active' ? 'active' : 'disabled'
}

export async function setDeployWorkflowEnabled(
  token: string,
  owner: string,
  repo: string,
  enabled: boolean
): Promise<'active' | 'disabled'> {
  const action = enabled ? 'enable' : 'disable'
  const response = await request(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/${DEPLOY_WORKFLOW}/${action}`,
    { method: 'PUT' }
  )
  if (response.status === 404) {
    throw new Error('This repository has no FTP deploy workflow to turn on.')
  }
  if (!response.ok && response.status !== 204) {
    throw await errorFrom(response, 'GitHub could not change the FTP deploy workflow.')
  }
  return enabled ? 'active' : 'disabled'
}
