import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Installable app: register the service worker when served over http(s) (not from a file or a sandboxed preview).
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !('Capacitor' in window)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {})
}
