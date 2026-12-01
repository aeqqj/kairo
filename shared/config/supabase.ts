export interface SupabaseConfig {
  url: string
  publishableKey: string
}

export function readSupabaseConfig(url?: string, publishableKey?: string): SupabaseConfig | undefined {
  if (!url && !publishableKey) return undefined
  if (!url || !publishableKey) {
    throw new Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
  }
  return { url, publishableKey }
}
