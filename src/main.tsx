import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource/fragment-mono'
import App from './App'
import './styles.css'

const root = document.getElementById('root')
if (!root) throw new Error('Git Fellow could not find its window.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
)
