export interface VerifiedIdentity {
  ownerId: string
}

export type VerifySession = (token: string) => Promise<VerifiedIdentity | null>

export async function verifiedIdentity(
  authorization: string | undefined,
  verifySession: VerifySession,
): Promise<VerifiedIdentity | null> {
  const token = authorization?.match(/^Bearer ([^\s,]+)$/i)?.[1]
  return token ? verifySession(token) : null
}
