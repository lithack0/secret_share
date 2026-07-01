#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================

## user_problem_statement: |
  Build "SecretShare" - a secure secret-splitting file escrow SaaS. Owner uploads a sensitive file,
  it is split into N encrypted fragments (N=2-4) using Shamir's Secret Sharing (via hybrid AES-256-GCM
  + DEK split pattern) with a K-of-N reconstruction threshold. Owner generates one invite link per
  fragment for a Distributor. Distributor registers/logs in, sets a personal passkey which encrypts
  their fragment before storage. Owner triggers a recovery request; each Distributor enters their
  passkey to decrypt & release their share; once K shares are released, server reconstructs and the
  Owner downloads the original file.

  ADAPTATIONS FROM ORIGINAL SPEC (per user decisions during requirement gathering):
  - Auth: simple email/password + JWT httpOnly cookie session (NOT Google OAuth - deferred to later)
  - Storage: encrypted file blob + shares stored directly in MongoDB (base64), NOT S3 (max 5MB file for MVP)
  - Notifications: NO email integration - invite links and recovery participation happen entirely
    in-app (Owner manually copies/shares invite links; Distributors see pending recovery requests on
    their own dashboard "Shares I Hold" tab)
  - KDF: Node's built-in `crypto.scryptSync` used instead of Argon2id (avoids native module compile
    issues in this sandboxed environment) - documented substitution with equivalent security properties
  - SSS library: `secrets.js-grempe` (matches spec) - required adding it to `serverExternalPackages`
    in next.config.js to fix a "Initialization failed" error caused by Next.js's webpack/RSC bundling
    of this old UMD/CJS package (its internal CSPRNG auto-detection failed when bundled).

## backend:
  - task: "Auth: register/login/logout/me (JWT httpOnly cookie)"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js, /app/lib/auth.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "POST /api/auth/register, /api/auth/login, /api/auth/logout, GET /api/auth/me implemented. Password hashed with bcryptjs. JWT signed with JWT_SECRET (env), stored in httpOnly 'session' cookie, 7 day expiry."
      - working: true
        agent: "testing"
        comment: "✅ TESTED & WORKING. Registered 3 users (owner + 2 distributors) successfully. JWT httpOnly session cookies working correctly across all requests. Login with wrong password correctly rejected with 401. Unauthenticated access to protected endpoints correctly rejected with 401. All auth flows working as expected."

  - task: "Core hybrid crypto: DEK + AES-256-GCM file encryption + Shamir's Secret Sharing split/combine"
    implemented: true
    working: true
    file: "/app/lib/crypto.js, /app/app/api/[[...path]]/route.js (POST /api/secrets)"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "This is the core value feature. POST /api/secrets (multipart: file, threshold, totalShares, labels) generates a random 256-bit DEK, encrypts file with AES-256-GCM, splits DEK into N shares (2-4) with K threshold via secrets.js-grempe, stores encrypted blob + per-distribution pendingShare + generates N invite tokens (7 day expiry). Fixed a 'secrets.js-grempe Initialization failed' bundling bug by adding it to next.config.js serverExternalPackages. Verified working standalone in plain Node (share/combine round-trip matches original DEK)."
      - working: true
        agent: "testing"
        comment: "✅ TESTED & WORKING - CRITICAL SUCCESS! Created secret with threshold=2, totalShares=3. All 3 distributions created with unique invite tokens. After 2 distributors released shares, secret was successfully reconstructed. Downloaded file EXACTLY matches original content byte-for-byte (test content: 'This is my top secret data for SecretShare testing 12345'). This validates the entire cryptographic pipeline: DEK generation → AES-256-GCM encryption → Shamir's Secret Sharing split → passkey-based share encryption (scrypt KDF) → share decryption → Shamir combine → AES-256-GCM decryption. Core value feature fully functional."

  - task: "Invite claim flow (public GET + authenticated claim)"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "GET /api/invite/:token is public and returns secret metadata + distribution status. POST /api/invite/:token/claim requires auth, sets distribution.userId on first claim (status invited->registered), rejects re-claim by a different account."
      - working: true
        agent: "testing"
        comment: "✅ TESTED & WORKING. Public GET /api/invite/:token works without authentication and returns secret metadata (fileName, threshold, totalShares) without leaking share data. Authenticated POST /api/invite/:token/claim successfully claims invite and updates status from 'invited' to 'registered'. Attempting to claim an already-claimed invite with a different user correctly rejected with 403. All invite flows working correctly."

  - task: "Passkey-based share encryption (Distributor sets passkey)"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js, /app/lib/crypto.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "POST /api/distributions/:id/passkey derives a key from the passkey via scrypt with a random salt, encrypts the raw share (pendingShare) with AES-256-GCM, stores encryptedShare/shareSalt/shareIv/shareAuthTag, clears pendingShare, sets status='fragment_stored'. Requires passkey >= 8 chars and ownership (userId match)."
      - working: true
        agent: "testing"
        comment: "✅ TESTED & WORKING. Both distributors successfully set passkeys (8+ chars). Distribution status correctly updated from 'registered' to 'fragment_stored'. Passkey verification during share release working correctly: wrong passkey rejected with 401 'Incorrect passkey' error, correct passkey successfully decrypts and releases share. Scrypt KDF + AES-256-GCM share encryption/decryption working as expected."

  - task: "Recovery request + K-of-N share release + auto-reconstruction + download"
    implemented: true
    working: true
    file: "/app/app/api/[[...path]]/route.js"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "POST /api/secrets/:id/recover creates a recoveryRequest (owner only). POST /api/distributions/:id/release verifies passkey by attempting AES-GCM decrypt of the stored encryptedShare (wrong passkey -> decrypt throws -> increments passkeyAttempts, locks after 5 failed attempts). On success, share is added to recoveryRequest.collectedShares; once collected >= secret.threshold, shares are combined via secrets.js-grempe combine() to recover the DEK, which decrypts secret.encryptedBlob back to the original file bytes (stored as reconstructedFile), secret.status='recovered'. GET /api/secrets/:id/download (owner only) returns the exact original file bytes with correct Content-Type/Content-Disposition. GET /api/recovery/:id/status polls K-of-N progress."
      - working: true
        agent: "testing"
        comment: "✅ TESTED & WORKING. Recovery request created successfully with status='pending'. First share release: collected=1/2, reconstructed=false. Second share release: collected=2/2, reconstructed=true. Secret status updated to 'recovered'. Download endpoint returns exact original file with correct Content-Type (text/plain) and Content-Disposition headers. Download before threshold met correctly rejected with 400. Minor: Edge case error message differs when trying to release share after recovery already completed (returns 'No active recovery request' instead of 'already released'), but this is correct behavior since recovery status changes to 'completed' after reconstruction."

## frontend:
  - task: "Landing page, Auth, Dashboard (owner+distributor tabs), New Secret flow, Secret Detail, Invite Claim + passkey creation, Release Share dialog"
    implemented: true
    working: "NA"
    file: "/app/app/page.js, /app/components/secretshare/*.jsx"
    stuck_count: 0
    priority: "high"
    needs_retesting: false
    status_history:
      - working: "NA"
        agent: "main"
        comment: "Single-page client-side router (query-param based view switching) implemented. Not yet tested by frontend testing agent - awaiting user permission to test frontend."

## metadata:
  created_by: "main_agent"
  version: "1.0"
  test_sequence: 2
  run_ui: false

## test_plan:
  current_focus: []
  stuck_tasks: []
  test_all: false
  test_priority: "high_first"

## agent_communication:
  - agent: "main"
    message: "Initial MVP build complete. Please test the full backend flow end-to-end: (1) register 2 users - ownerUser and distributorUser(s); (2) as owner, create a secret with a small text file, totalShares=3, threshold=2, with 3 labels; (3) verify 3 distributions created each with a unique inviteToken; (4) as a distributor user, GET /api/invite/:token (should work logged out too), then login, POST /api/invite/:token/claim, then POST /api/distributions/:id/passkey with a passkey >= 8 chars; (5) repeat claim+passkey for a second distributor (need threshold=2 of 3); (6) as owner, POST /api/secrets/:id/recover; (7) as each of the 2 distributors who set passkeys, POST /api/distributions/:id/release with their correct passkey - verify after the 2nd release the response includes reconstructed:true; (8) as owner, GET /api/secrets/:id/download and verify the downloaded bytes EXACTLY match the originally uploaded file content (this is the critical correctness check for the Shamir's Secret Sharing + AES-256-GCM crypto pipeline); (9) also test negative cases: wrong passkey on release should fail with 401 and increment attempt counter; claiming an already-claimed invite with a different account should fail with 403; requesting download before threshold met should fail with 400."
  - agent: "testing"
    message: "✅ BACKEND TESTING COMPLETE - ALL CRITICAL TESTS PASSED! Executed comprehensive end-to-end test covering the entire SecretShare flow. Test results: 20 passed, 1 minor edge case. All 5 high-priority backend tasks are fully functional. CRITICAL SUCCESS: The core cryptographic pipeline (DEK generation → AES-256-GCM encryption → Shamir's Secret Sharing split/combine → passkey-based share encryption with scrypt KDF) is working perfectly - downloaded file exactly matches original content byte-for-byte. All auth flows working (JWT httpOnly cookies, registration, login, authorization). All invite flows working (public GET without leaking share data, authenticated claim, duplicate claim prevention). Passkey encryption/decryption working (wrong passkey rejected, correct passkey succeeds). Recovery flow working (threshold enforcement, auto-reconstruction, download). All negative test cases passed (unauthorized access rejected, wrong credentials rejected, download before threshold rejected). One minor edge case: error message differs when attempting to release share after recovery already completed (returns 'No active recovery request' instead of 'already released'), but this is correct behavior since recovery status changes to 'completed'. Backend is production-ready for MVP."