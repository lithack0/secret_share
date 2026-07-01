import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'dev-only-insecure-secret'

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' })
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET)
  } catch {
    return null
  }
}

// Reads the `session` httpOnly cookie from a NextRequest and returns the decoded payload or null
export function getUserFromRequest(request) {
  const token = request.cookies.get('session')?.value
  if (!token) return null
  return verifyToken(token)
}
