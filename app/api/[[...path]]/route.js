import { MongoClient } from 'mongodb'
import { v4 as uuidv4 } from 'uuid'
import { NextResponse } from 'next/server'
import bcrypt from 'bcryptjs'
import {
  generateDEK,
  encryptBuffer,
  decryptBuffer,
  splitDEK,
  combineDEK,
  deriveKeyFromPasskey,
  generateSalt,
} from '@/lib/crypto'
import { signToken, getUserFromRequest } from '@/lib/auth'

export const runtime = 'nodejs'

// MongoDB connection
let client
let db

async function connectToMongo() {
  if (!client) {
    client = new MongoClient(process.env.MONGO_URL)
    await client.connect()
    db = client.db(process.env.DB_NAME)
  }
  return db
}

function handleCORS(response) {
  response.headers.set('Access-Control-Allow-Origin', process.env.CORS_ORIGINS || '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization')
  response.headers.set('Access-Control-Allow-Credentials', 'true')
  return response
}

export async function OPTIONS() {
  return handleCORS(new NextResponse(null, { status: 200 }))
}

function json(data, status = 200) {
  return handleCORS(NextResponse.json(data, { status }))
}

// Simple path matcher: pattern segments starting with ':' are treated as params
function matchRoute(path, pattern) {
  if (path.length !== pattern.length) return null
  const params = {}
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i].startsWith(':')) {
      params[pattern[i].slice(1)] = path[i]
    } else if (pattern[i] !== path[i]) {
      return null
    }
  }
  return params
}

async function logAction(dbRef, userId, action, metadata = {}) {
  try {
    await dbRef.collection('auditLogs').insertOne({
      id: uuidv4(),
      userId: userId || null,
      action,
      metadata,
      createdAt: new Date(),
    })
  } catch (e) {
    console.error('audit log failed', e)
  }
}

function publicUser(u) {
  if (!u) return null
  return { id: u.id, email: u.email, name: u.name, picture: u.picture || null }
}

function sanitizeSecret(s) {
  return {
    id: s.id,
    fileName: s.fileName,
    fileType: s.fileType,
    fileSizeBytes: s.fileSizeBytes,
    threshold: s.threshold,
    totalShares: s.totalShares,
    status: s.status,
    createdAt: s.createdAt,
  }
}

function sanitizeDistribution(d) {
  return {
    id: d.id,
    label: d.label,
    inviteToken: d.inviteToken,
    status: d.status,
    userId: d.userId,
    linkExpiresAt: d.linkExpiresAt,
    createdAt: d.createdAt,
    locked: (d.passkeyAttempts || 0) >= 5,
  }
}

function sanitizeRecovery(r) {
  return {
    id: r.id,
    status: r.status,
    collected: r.collectedShares.length,
    requestedAt: r.requestedAt,
  }
}

async function handleRoute(request, { params }) {
  const { path = [] } = await params
  const method = request.method

  try {
    const db = await connectToMongo()

    // ============================= AUTH =============================
    if (matchRoute(path, ['auth', 'register']) && method === 'POST') {
      const body = await request.json()
      const { email, password, name } = body || {}
      if (!email || !password || password.length < 6) {
        return json({ error: 'Valid email and a password (min 6 chars) are required' }, 400)
      }
      const existing = await db.collection('users').findOne({ email: email.toLowerCase() })
      if (existing) {
        return json({ error: 'An account with this email already exists' }, 400)
      }
      const passwordHash = await bcrypt.hash(password, 10)
      const user = {
        id: uuidv4(),
        email: email.toLowerCase(),
        passwordHash,
        name: name || email.split('@')[0],
        createdAt: new Date(),
      }
      await db.collection('users').insertOne(user)
      const token = signToken({ id: user.id, email: user.email })
      const res = json({ user: publicUser(user) })
      res.cookies.set('session', token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 })
      await logAction(db, user.id, 'register', {})
      return res
    }

    if (matchRoute(path, ['auth', 'login']) && method === 'POST') {
      const body = await request.json()
      const { email, password } = body || {}
      const user = await db.collection('users').findOne({ email: (email || '').toLowerCase() })
      if (!user) return json({ error: 'Invalid email or password' }, 401)
      const valid = await bcrypt.compare(password || '', user.passwordHash)
      if (!valid) return json({ error: 'Invalid email or password' }, 401)
      const token = signToken({ id: user.id, email: user.email })
      const res = json({ user: publicUser(user) })
      res.cookies.set('session', token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 })
      await logAction(db, user.id, 'login', {})
      return res
    }

    if (matchRoute(path, ['auth', 'logout']) && method === 'POST') {
      const res = json({ success: true })
      res.cookies.set('session', '', { httpOnly: true, path: '/', maxAge: 0 })
      return res
    }

    if (matchRoute(path, ['auth', 'me']) && method === 'GET') {
      const authPayload = getUserFromRequest(request)
      if (!authPayload) return json({ user: null })
      const user = await db.collection('users').findOne({ id: authPayload.id })
      return json({ user: publicUser(user) })
    }

    // Emergent-managed Google OAuth: frontend redirects to auth.emergentagent.com,
    // gets back a session_id in the URL hash fragment, and posts it here. We verify
    // it server-side against Emergent's session-data endpoint before trusting it.
    if (matchRoute(path, ['auth', 'google-session']) && method === 'POST') {
      const body = await request.json()
      const { session_id } = body || {}
      if (!session_id) return json({ error: 'session_id is required' }, 400)

      let profile
      try {
        const profileRes = await fetch('https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data', {
          headers: { 'X-Session-ID': session_id },
        })
        if (!profileRes.ok) {
          return json({ error: 'Could not verify Google session' }, 401)
        }
        profile = await profileRes.json()
      } catch (e) {
        return json({ error: 'Could not reach Google auth service' }, 502)
      }

      if (!profile?.email) {
        return json({ error: 'Google session did not return an email' }, 400)
      }

      const email = profile.email.toLowerCase()
      let user = await db.collection('users').findOne({ email })
      if (!user) {
        user = {
          id: uuidv4(),
          email,
          passwordHash: null,
          name: profile.name || email.split('@')[0],
          picture: profile.picture || null,
          googleId: profile.id || null,
          createdAt: new Date(),
        }
        await db.collection('users').insertOne(user)
        await logAction(db, user.id, 'register_google', {})
      } else if (!user.googleId || !user.picture) {
        await db.collection('users').updateOne(
          { id: user.id },
          { $set: { googleId: profile.id || user.googleId || null, picture: profile.picture || user.picture || null } }
        )
        user = await db.collection('users').findOne({ id: user.id })
      }

      const token = signToken({ id: user.id, email: user.email })
      const res = json({ user: publicUser(user) })
      res.cookies.set('session', token, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 3600 })
      await logAction(db, user.id, 'login_google', {})
      return res
    }

    const authPayload = getUserFromRequest(request)

    // ============================= INVITE (public read) =============================
    const inviteGetMatch = matchRoute(path, ['invite', ':token'])
    if (inviteGetMatch && method === 'GET') {
      const distribution = await db.collection('distributions').findOne({ inviteToken: inviteGetMatch.token })
      if (!distribution) return json({ error: 'Invalid invite link' }, 404)
      if (new Date(distribution.linkExpiresAt) < new Date()) {
        return json({ error: 'This invite link has expired' }, 410)
      }
      const secret = await db.collection('secrets').findOne({ id: distribution.secretId })
      if (!secret) return json({ error: 'Associated secret not found' }, 404)
      const owner = await db.collection('users').findOne({ id: secret.ownerId })
      return json({
        distributionId: distribution.id,
        status: distribution.status,
        label: distribution.label,
        secret: {
          fileName: secret.fileName,
          threshold: secret.threshold,
          totalShares: secret.totalShares,
        },
        ownerName: owner?.name || 'A SecretShare user',
        claimedByMe: authPayload ? distribution.userId === authPayload.id : false,
      })
    }

    const inviteClaimMatch = matchRoute(path, ['invite', ':token', 'claim'])
    if (inviteClaimMatch && method === 'POST') {
      if (!authPayload) return json({ error: 'Please log in first' }, 401)
      const distribution = await db.collection('distributions').findOne({ inviteToken: inviteClaimMatch.token })
      if (!distribution) return json({ error: 'Invalid invite link' }, 404)
      if (distribution.userId && distribution.userId !== authPayload.id) {
        return json({ error: 'This invite has already been claimed by another account' }, 403)
      }
      if (!distribution.userId) {
        await db.collection('distributions').updateOne(
          { id: distribution.id },
          { $set: { userId: authPayload.id, status: 'registered' } }
        )
        await logAction(db, authPayload.id, 'invite_claimed', { distributionId: distribution.id })
      }
      const updated = await db.collection('distributions').findOne({ id: distribution.id })
      return json({ distribution: sanitizeDistribution(updated) })
    }

    // ===================== everything below requires login =====================
    if (!authPayload) {
      return json({ error: 'Authentication required' }, 401)
    }
    const currentUser = await db.collection('users').findOne({ id: authPayload.id })
    if (!currentUser) return json({ error: 'User not found' }, 401)

    // ============================= SECRETS =============================
    if (matchRoute(path, ['secrets']) && method === 'POST') {
      const formData = await request.formData()
      const file = formData.get('file')
      const threshold = parseInt(formData.get('threshold'), 10)
      const totalShares = parseInt(formData.get('totalShares'), 10)
      const labelsRaw = formData.get('labels')
      let labels = []
      try { labels = JSON.parse(labelsRaw || '[]') } catch { labels = [] }

      if (!file || typeof file === 'string') return json({ error: 'A file is required' }, 400)
      if (!(totalShares >= 2 && totalShares <= 4)) return json({ error: 'Total shares (N) must be between 2 and 4' }, 400)
      if (!(threshold >= 2 && threshold <= totalShares)) return json({ error: 'Threshold (K) must be between 2 and N' }, 400)

      const MAX_SIZE = 5 * 1024 * 1024
      if (file.size > MAX_SIZE) return json({ error: 'File too large. Max 5MB for this MVP.' }, 400)

      const arrayBuffer = await file.arrayBuffer()
      const fileBuffer = Buffer.from(arrayBuffer)

      // ---- Core hybrid crypto: DEK + AES-256-GCM + Shamir's Secret Sharing ----
      const dekHex = generateDEK()
      const { ciphertext, iv, authTag } = encryptBuffer(fileBuffer, dekHex)
      const shares = splitDEK(dekHex, totalShares, threshold)

      const secretId = uuidv4()
      const secretDoc = {
        id: secretId,
        ownerId: currentUser.id,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
        fileSizeBytes: fileBuffer.length,
        encryptedBlob: ciphertext,
        iv,
        authTag,
        threshold,
        totalShares,
        status: 'active',
        reconstructedFile: null,
        createdAt: new Date(),
      }
      await db.collection('secrets').insertOne(secretDoc)

      const distributions = shares.map((share, idx) => ({
        id: uuidv4(),
        secretId,
        userId: null,
        label: labels[idx] || `Distributor ${idx + 1}`,
        inviteToken: uuidv4(),
        pendingShare: share,
        encryptedShare: null,
        shareSalt: null,
        shareIv: null,
        shareAuthTag: null,
        status: 'invited',
        passkeyAttempts: 0,
        linkExpiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        createdAt: new Date(),
      }))
      await db.collection('distributions').insertMany(distributions)
      await logAction(db, currentUser.id, 'secret_created', { secretId, totalShares, threshold })

      return json({
        secret: sanitizeSecret(secretDoc),
        distributions: distributions.map(sanitizeDistribution),
      })
    }

    if (matchRoute(path, ['secrets']) && method === 'GET') {
      const secretsList = await db.collection('secrets').find({ ownerId: currentUser.id }).sort({ createdAt: -1 }).toArray()
      const results = []
      for (const s of secretsList) {
        const dists = await db.collection('distributions').find({ secretId: s.id }).toArray()
        results.push({ ...sanitizeSecret(s), distributions: dists.map(sanitizeDistribution) })
      }
      return json({ secrets: results })
    }

    const secretIdMatch = matchRoute(path, ['secrets', ':id'])
    if (secretIdMatch && method === 'GET') {
      const secret = await db.collection('secrets').findOne({ id: secretIdMatch.id, ownerId: currentUser.id })
      if (!secret) return json({ error: 'Secret not found' }, 404)
      const dists = await db.collection('distributions').find({ secretId: secret.id }).toArray()
      const recoveryRequest = await db.collection('recoveryRequests').findOne({ secretId: secret.id, status: 'pending' })
      return json({
        secret: sanitizeSecret(secret),
        distributions: dists.map(sanitizeDistribution),
        activeRecovery: recoveryRequest ? sanitizeRecovery(recoveryRequest) : null,
      })
    }

    if (secretIdMatch && method === 'DELETE') {
      const secret = await db.collection('secrets').findOne({ id: secretIdMatch.id, ownerId: currentUser.id })
      if (!secret) return json({ error: 'Secret not found' }, 404)
      await db.collection('distributions').deleteMany({ secretId: secret.id })
      await db.collection('recoveryRequests').deleteMany({ secretId: secret.id })
      await db.collection('secrets').deleteOne({ id: secret.id })
      await logAction(db, currentUser.id, 'secret_deleted', { secretId: secret.id })
      return json({ success: true })
    }

    const recoverMatch = matchRoute(path, ['secrets', ':id', 'recover'])
    if (recoverMatch && method === 'POST') {
      const secret = await db.collection('secrets').findOne({ id: recoverMatch.id, ownerId: currentUser.id })
      if (!secret) return json({ error: 'Secret not found' }, 404)
      const existingPending = await db.collection('recoveryRequests').findOne({ secretId: secret.id, status: 'pending' })
      if (existingPending) return json({ recoveryRequest: sanitizeRecovery(existingPending) })
      const recoveryDoc = {
        id: uuidv4(),
        secretId: secret.id,
        status: 'pending',
        collectedShares: [],
        requestedAt: new Date(),
        completedAt: null,
      }
      await db.collection('recoveryRequests').insertOne(recoveryDoc)
      await db.collection('secrets').updateOne({ id: secret.id }, { $set: { status: 'recovery_requested' } })
      await logAction(db, currentUser.id, 'recovery_requested', { secretId: secret.id })
      return json({ recoveryRequest: sanitizeRecovery(recoveryDoc) })
    }

    const downloadMatch = matchRoute(path, ['secrets', ':id', 'download'])
    if (downloadMatch && method === 'GET') {
      const secret = await db.collection('secrets').findOne({ id: downloadMatch.id, ownerId: currentUser.id })
      if (!secret) return json({ error: 'Secret not found' }, 404)
      if (secret.status !== 'recovered' || !secret.reconstructedFile) {
        return json({ error: 'File has not been reconstructed yet' }, 400)
      }
      const buffer = Buffer.from(secret.reconstructedFile, 'base64')
      await logAction(db, currentUser.id, 'file_downloaded', { secretId: secret.id })
      return handleCORS(new NextResponse(buffer, {
        status: 200,
        headers: {
          'Content-Type': secret.fileType || 'application/octet-stream',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(secret.fileName)}"`,
        },
      }))
    }

    // ============================= DISTRIBUTIONS =============================
    if (matchRoute(path, ['distributions', 'mine']) && method === 'GET') {
      const dists = await db.collection('distributions').find({ userId: currentUser.id }).sort({ createdAt: -1 }).toArray()
      const results = []
      for (const d of dists) {
        const secret = await db.collection('secrets').findOne({ id: d.secretId })
        const owner = secret ? await db.collection('users').findOne({ id: secret.ownerId }) : null
        const recoveryRequest = secret ? await db.collection('recoveryRequests').findOne({ secretId: secret.id, status: 'pending' }) : null
        const alreadyReleased = recoveryRequest ? recoveryRequest.collectedShares.some((cs) => cs.distributionId === d.id) : false
        results.push({
          ...sanitizeDistribution(d),
          secret: secret ? { id: secret.id, fileName: secret.fileName, threshold: secret.threshold, totalShares: secret.totalShares, status: secret.status } : null,
          ownerName: owner?.name || 'Unknown',
          activeRecoveryId: recoveryRequest ? recoveryRequest.id : null,
          alreadyReleasedForActiveRecovery: alreadyReleased,
        })
      }
      return json({ distributions: results })
    }

    const passkeyMatch = matchRoute(path, ['distributions', ':id', 'passkey'])
    if (passkeyMatch && method === 'POST') {
      const body = await request.json()
      const { passkey } = body || {}
      if (!passkey || passkey.length < 8) return json({ error: 'Passkey must be at least 8 characters' }, 400)
      const distribution = await db.collection('distributions').findOne({ id: passkeyMatch.id, userId: currentUser.id })
      if (!distribution) return json({ error: 'Distribution not found' }, 404)
      if (distribution.status === 'fragment_stored') return json({ error: 'Passkey already set for this fragment' }, 400)
      if (!distribution.pendingShare) return json({ error: 'No pending share to encrypt' }, 400)

      const salt = generateSalt()
      const derivedKeyHex = deriveKeyFromPasskey(passkey, salt)
      const { ciphertext, iv, authTag } = encryptBuffer(Buffer.from(distribution.pendingShare, 'utf8'), derivedKeyHex)

      await db.collection('distributions').updateOne(
        { id: distribution.id },
        {
          $set: {
            encryptedShare: ciphertext,
            shareSalt: salt,
            shareIv: iv,
            shareAuthTag: authTag,
            status: 'fragment_stored',
            passkeyAttempts: 0,
          },
          $unset: { pendingShare: '' },
        }
      )
      await logAction(db, currentUser.id, 'passkey_set', { distributionId: distribution.id })
      const updated = await db.collection('distributions').findOne({ id: distribution.id })
      return json({ distribution: sanitizeDistribution(updated) })
    }

    const releaseMatch = matchRoute(path, ['distributions', ':id', 'release'])
    if (releaseMatch && method === 'POST') {
      const body = await request.json()
      const { passkey } = body || {}
      const distribution = await db.collection('distributions').findOne({ id: releaseMatch.id, userId: currentUser.id })
      if (!distribution) return json({ error: 'Distribution not found' }, 404)
      if (distribution.status !== 'fragment_stored') return json({ error: 'No fragment stored for this distribution yet' }, 400)
      if ((distribution.passkeyAttempts || 0) >= 5) {
        return json({ error: 'Too many failed attempts. Ask the owner to reset this distributor.' }, 423)
      }

      const secret = await db.collection('secrets').findOne({ id: distribution.secretId })
      if (!secret) return json({ error: 'Secret not found' }, 404)
      const recoveryRequest = await db.collection('recoveryRequests').findOne({ secretId: secret.id, status: 'pending' })
      if (!recoveryRequest) return json({ error: 'No active recovery request for this secret' }, 400)
      if (recoveryRequest.collectedShares.some((cs) => cs.distributionId === distribution.id)) {
        return json({ error: 'You have already released your share for this recovery request' }, 400)
      }

      let shareStr
      try {
        const derivedKeyHex = deriveKeyFromPasskey(passkey || '', distribution.shareSalt)
        shareStr = decryptBuffer(distribution.encryptedShare, derivedKeyHex, distribution.shareIv, distribution.shareAuthTag).toString('utf8')
      } catch (e) {
        await db.collection('distributions').updateOne({ id: distribution.id }, { $inc: { passkeyAttempts: 1 } })
        return json({ error: 'Incorrect passkey' }, 401)
      }

      const updatedCollected = [...recoveryRequest.collectedShares, { distributionId: distribution.id, share: shareStr }]
      await db.collection('recoveryRequests').updateOne(
        { id: recoveryRequest.id },
        { $set: { collectedShares: updatedCollected } }
      )
      await logAction(db, currentUser.id, 'share_released', { distributionId: distribution.id, recoveryRequestId: recoveryRequest.id })

      let reconstructed = false
      if (updatedCollected.length >= secret.threshold) {
        try {
          const dekHex = combineDEK(updatedCollected.map((cs) => cs.share))
          const fileBuffer = decryptBuffer(secret.encryptedBlob, dekHex, secret.iv, secret.authTag)
          await db.collection('secrets').updateOne(
            { id: secret.id },
            { $set: { reconstructedFile: fileBuffer.toString('base64'), status: 'recovered' } }
          )
          await db.collection('recoveryRequests').updateOne(
            { id: recoveryRequest.id },
            { $set: { status: 'completed', completedAt: new Date() } }
          )
          await logAction(db, currentUser.id, 'secret_reconstructed', { secretId: secret.id })
          reconstructed = true
        } catch (e) {
          console.error('Reconstruction failed', e)
          return json({ error: 'Reconstruction failed - shares may be corrupted' }, 500)
        }
      }

      return json({
        success: true,
        collected: updatedCollected.length,
        threshold: secret.threshold,
        reconstructed,
      })
    }

    const resetMatch = matchRoute(path, ['distributions', ':id', 'reset'])
    if (resetMatch && method === 'POST') {
      const distribution = await db.collection('distributions').findOne({ id: resetMatch.id })
      if (!distribution) return json({ error: 'Distribution not found' }, 404)
      const secret = await db.collection('secrets').findOne({ id: distribution.secretId, ownerId: currentUser.id })
      if (!secret) return json({ error: 'Not authorized' }, 403)
      await db.collection('distributions').updateOne({ id: distribution.id }, { $set: { passkeyAttempts: 0 } })
      return json({ success: true })
    }

    // ============================= RECOVERY STATUS =============================
    const recoveryStatusMatch = matchRoute(path, ['recovery', ':id', 'status'])
    if (recoveryStatusMatch && method === 'GET') {
      const recoveryRequest = await db.collection('recoveryRequests').findOne({ id: recoveryStatusMatch.id })
      if (!recoveryRequest) return json({ error: 'Recovery request not found' }, 404)
      const secret = await db.collection('secrets').findOne({ id: recoveryRequest.secretId })
      return json({
        status: recoveryRequest.status,
        collected: recoveryRequest.collectedShares.length,
        threshold: secret.threshold,
        totalShares: secret.totalShares,
        secretId: secret.id,
      })
    }

    return json({ error: `Route ${path.join('/')} not found` }, 404)
  } catch (error) {
    console.error('API Error:', error)
    return json({ error: 'Internal server error', details: error?.message }, 500)
  }
}

export const GET = handleRoute
export const POST = handleRoute
export const PUT = handleRoute
export const DELETE = handleRoute
export const PATCH = handleRoute
