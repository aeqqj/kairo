import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { readSupabaseConfig } from '../shared/config/supabase'
import App from './App'
import './index.css'

async function start() {
  const supabase = readSupabaseConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
  const authClient = supabase
    ? (await import('./features/account/supabase')).createSupabaseAuthClient(supabase, window.location.origin)
    : undefined

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App authClient={authClient} />
    </StrictMode>,
  )
}

void start()
