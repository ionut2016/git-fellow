import type { GitFlowApi } from '../shared/types'

declare global {
  interface Window {
    gitflow: GitFlowApi
  }
}

export {}
