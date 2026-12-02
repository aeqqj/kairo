export interface AuthUser {
  id: string
  email: string
  name?: string
}

export type SessionStatus = 'guest' | 'signed-in' | 'pending'

export type PendingResumeAction =
  | { type: 'save-run'; label?: string; onResume?: () => void }
  | { type: 'open-history'; label?: string; onResume?: () => void }
  | { type: 'custom'; label: string; onResume: () => void }

export interface SignInCredentials {
  email: string
  password: string
}

export interface SignUpInput {
  email: string
  password: string
}

export interface RequestResetInput {
  email: string
}

export interface ResetPasswordInput {
  recoverySession?: { accessToken: string; refreshToken: string }
  password: string
}

export interface AuthClient {
  getSession(): Promise<AuthUser | null>
  subscribeToSession?(listener: (user: AuthUser | null) => void): () => void
  getAccessToken?(): Promise<string | null>
  signIn(credentials: SignInCredentials): Promise<AuthUser>
  signUp(input: SignUpInput): Promise<AuthUser | null>
  signOut(): Promise<void>
  requestPasswordReset(input: RequestResetInput): Promise<void>
  resetPassword(input: ResetPasswordInput): Promise<void>
}
