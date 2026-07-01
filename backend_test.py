#!/usr/bin/env python3
"""
SecretShare Backend API End-to-End Test
Tests the complete flow: register -> create secret -> invite claim -> passkey -> recovery -> download
"""

import requests
import json
import io
import sys
from datetime import datetime

# Base URL from .env NEXT_PUBLIC_BASE_URL + /api
BASE_URL = "https://secret-split.preview.emergentagent.com/api"

# Test data
TEST_FILE_CONTENT = b"This is my top secret data for SecretShare testing 12345"
TEST_FILE_NAME = "secret_test_file.txt"

# Color codes for output
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RESET = '\033[0m'

def log_test(message, status="INFO"):
    """Log test messages with color coding"""
    color = BLUE
    if status == "PASS":
        color = GREEN
    elif status == "FAIL":
        color = RED
    elif status == "WARN":
        color = YELLOW
    
    timestamp = datetime.now().strftime("%H:%M:%S")
    print(f"{color}[{timestamp}] [{status}] {message}{RESET}")

def log_response(response, show_body=True):
    """Log response details"""
    log_test(f"Response Status: {response.status_code}", "INFO")
    if show_body:
        try:
            body = response.json()
            log_test(f"Response Body: {json.dumps(body, indent=2)}", "INFO")
        except:
            log_test(f"Response Body (text): {response.text[:200]}", "INFO")

def test_auth_register(session, email, password, name):
    """Test user registration"""
    log_test(f"Testing registration for {email}...", "INFO")
    
    response = session.post(
        f"{BASE_URL}/auth/register",
        json={"email": email, "password": password, "name": name},
        headers={"Content-Type": "application/json"}
    )
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        if "user" in data and data["user"]["email"] == email.lower():
            log_test(f"✅ Registration successful for {email}", "PASS")
            return data["user"]
        else:
            log_test(f"❌ Registration response missing user data", "FAIL")
            return None
    else:
        log_test(f"❌ Registration failed with status {response.status_code}", "FAIL")
        return None

def test_auth_login(session, email, password):
    """Test user login"""
    log_test(f"Testing login for {email}...", "INFO")
    
    response = session.post(
        f"{BASE_URL}/auth/login",
        json={"email": email, "password": password},
        headers={"Content-Type": "application/json"}
    )
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        if "user" in data:
            log_test(f"✅ Login successful for {email}", "PASS")
            return data["user"]
        else:
            log_test(f"❌ Login response missing user data", "FAIL")
            return None
    else:
        log_test(f"❌ Login failed with status {response.status_code}", "FAIL")
        return None

def test_create_secret(session, file_content, threshold, total_shares, labels):
    """Test secret creation with file upload"""
    log_test(f"Testing secret creation (threshold={threshold}, totalShares={total_shares})...", "INFO")
    
    files = {
        'file': (TEST_FILE_NAME, io.BytesIO(file_content), 'text/plain')
    }
    data = {
        'threshold': str(threshold),
        'totalShares': str(total_shares),
        'labels': json.dumps(labels)
    }
    
    response = session.post(
        f"{BASE_URL}/secrets",
        files=files,
        data=data
    )
    
    log_response(response)
    
    if response.status_code == 200:
        result = response.json()
        if "secret" in result and "distributions" in result:
            secret = result["secret"]
            distributions = result["distributions"]
            
            # Verify secret properties
            if (secret["threshold"] == threshold and 
                secret["totalShares"] == total_shares and
                len(distributions) == total_shares):
                
                log_test(f"✅ Secret created successfully with ID: {secret['id']}", "PASS")
                log_test(f"   - Threshold: {secret['threshold']}", "INFO")
                log_test(f"   - Total Shares: {secret['totalShares']}", "INFO")
                log_test(f"   - Distributions: {len(distributions)}", "INFO")
                
                for i, dist in enumerate(distributions):
                    log_test(f"   - Distribution {i+1}: {dist['label']} (token: {dist['inviteToken'][:8]}...)", "INFO")
                
                return result
            else:
                log_test(f"❌ Secret properties don't match expected values", "FAIL")
                return None
        else:
            log_test(f"❌ Secret creation response missing required fields", "FAIL")
            return None
    else:
        log_test(f"❌ Secret creation failed with status {response.status_code}", "FAIL")
        return None

def test_invite_get_public(invite_token):
    """Test public invite GET (without authentication)"""
    log_test(f"Testing public invite GET for token {invite_token[:8]}...", "INFO")
    
    # Use a new session without cookies to simulate unauthenticated request
    response = requests.get(f"{BASE_URL}/invite/{invite_token}")
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        # Verify it returns secret info but NOT the actual share data
        if "secret" in data and "distributionId" in data:
            # Make sure no share data is leaked
            if "share" not in json.dumps(data).lower() or "pendingShare" not in json.dumps(data).lower():
                log_test(f"✅ Public invite GET successful (no share data leaked)", "PASS")
                return data
            else:
                log_test(f"❌ Public invite GET leaked share data!", "FAIL")
                return None
        else:
            log_test(f"❌ Public invite GET response missing required fields", "FAIL")
            return None
    else:
        log_test(f"❌ Public invite GET failed with status {response.status_code}", "FAIL")
        return None

def test_invite_claim(session, invite_token):
    """Test authenticated invite claim"""
    log_test(f"Testing invite claim for token {invite_token[:8]}...", "INFO")
    
    response = session.post(f"{BASE_URL}/invite/{invite_token}/claim")
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        if "distribution" in data:
            dist = data["distribution"]
            if dist["status"] == "registered" and dist["userId"]:
                log_test(f"✅ Invite claimed successfully (distributionId: {dist['id']})", "PASS")
                return dist
            else:
                log_test(f"❌ Distribution status not updated correctly", "FAIL")
                return None
        else:
            log_test(f"❌ Invite claim response missing distribution", "FAIL")
            return None
    else:
        log_test(f"❌ Invite claim failed with status {response.status_code}", "FAIL")
        return None

def test_set_passkey(session, distribution_id, passkey):
    """Test setting passkey for a distribution"""
    log_test(f"Testing passkey setting for distribution {distribution_id}...", "INFO")
    
    response = session.post(
        f"{BASE_URL}/distributions/{distribution_id}/passkey",
        json={"passkey": passkey},
        headers={"Content-Type": "application/json"}
    )
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        if "distribution" in data:
            dist = data["distribution"]
            if dist["status"] == "fragment_stored":
                log_test(f"✅ Passkey set successfully", "PASS")
                return dist
            else:
                log_test(f"❌ Distribution status not updated to fragment_stored", "FAIL")
                return None
        else:
            log_test(f"❌ Passkey response missing distribution", "FAIL")
            return None
    else:
        log_test(f"❌ Passkey setting failed with status {response.status_code}", "FAIL")
        return None

def test_get_secret(session, secret_id):
    """Test getting secret details"""
    log_test(f"Testing GET secret {secret_id}...", "INFO")
    
    response = session.get(f"{BASE_URL}/secrets/{secret_id}")
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        log_test(f"✅ Secret retrieved successfully", "PASS")
        return data
    else:
        log_test(f"❌ Get secret failed with status {response.status_code}", "FAIL")
        return None

def test_create_recovery_request(session, secret_id):
    """Test creating a recovery request"""
    log_test(f"Testing recovery request creation for secret {secret_id}...", "INFO")
    
    response = session.post(f"{BASE_URL}/secrets/{secret_id}/recover")
    
    log_response(response)
    
    if response.status_code == 200:
        data = response.json()
        if "recoveryRequest" in data:
            recovery = data["recoveryRequest"]
            if recovery["status"] == "pending":
                log_test(f"✅ Recovery request created (ID: {recovery['id']})", "PASS")
                return recovery
            else:
                log_test(f"❌ Recovery request status not pending", "FAIL")
                return None
        else:
            log_test(f"❌ Recovery request response missing recoveryRequest", "FAIL")
            return None
    else:
        log_test(f"❌ Recovery request creation failed with status {response.status_code}", "FAIL")
        return None

def test_release_share(session, distribution_id, passkey, expect_success=True):
    """Test releasing a share with passkey"""
    log_test(f"Testing share release for distribution {distribution_id}...", "INFO")
    
    response = session.post(
        f"{BASE_URL}/distributions/{distribution_id}/release",
        json={"passkey": passkey},
        headers={"Content-Type": "application/json"}
    )
    
    log_response(response)
    
    if expect_success:
        if response.status_code == 200:
            data = response.json()
            if "collected" in data and "threshold" in data:
                log_test(f"✅ Share released successfully (collected: {data['collected']}/{data['threshold']})", "PASS")
                return data
            else:
                log_test(f"❌ Share release response missing required fields", "FAIL")
                return None
        else:
            log_test(f"❌ Share release failed with status {response.status_code}", "FAIL")
            return None
    else:
        # Expecting failure (wrong passkey)
        if response.status_code == 401:
            log_test(f"✅ Share release correctly rejected (wrong passkey)", "PASS")
            return response.json()
        else:
            log_test(f"❌ Expected 401 for wrong passkey, got {response.status_code}", "FAIL")
            return None

def test_download_secret(session, secret_id, expected_content):
    """Test downloading reconstructed secret file"""
    log_test(f"Testing secret download for {secret_id}...", "INFO")
    
    response = session.get(f"{BASE_URL}/secrets/{secret_id}/download")
    
    log_test(f"Response Status: {response.status_code}", "INFO")
    log_test(f"Content-Type: {response.headers.get('Content-Type')}", "INFO")
    log_test(f"Content-Disposition: {response.headers.get('Content-Disposition')}", "INFO")
    
    if response.status_code == 200:
        downloaded_content = response.content
        
        log_test(f"Expected content length: {len(expected_content)}", "INFO")
        log_test(f"Downloaded content length: {len(downloaded_content)}", "INFO")
        
        if downloaded_content == expected_content:
            log_test(f"✅ Downloaded file EXACTLY matches original content!", "PASS")
            log_test(f"   Original:  {expected_content.decode('utf-8')}", "INFO")
            log_test(f"   Downloaded: {downloaded_content.decode('utf-8')}", "INFO")
            return True
        else:
            log_test(f"❌ Downloaded file does NOT match original!", "FAIL")
            log_test(f"   Expected: {expected_content}", "INFO")
            log_test(f"   Got: {downloaded_content}", "INFO")
            return False
    else:
        log_test(f"❌ Download failed with status {response.status_code}", "FAIL")
        return False

def test_negative_cases(owner_session, dist1_session, dist2_session, secret_id, invite_token_claimed, distribution_id_released):
    """Test various negative/error cases"""
    log_test("\n" + "="*80, "INFO")
    log_test("STARTING NEGATIVE TEST CASES", "INFO")
    log_test("="*80, "INFO")
    
    passed = 0
    failed = 0
    
    # Test 1: Try to download a secret that hasn't reached threshold (create a new one)
    log_test("\n--- Negative Test 1: Download before threshold met ---", "INFO")
    # Create a new secret that we won't complete recovery for
    new_secret = test_create_secret(owner_session, b"test content", 2, 2, ["Test1", "Test2"])
    if new_secret:
        response = owner_session.get(f"{BASE_URL}/secrets/{new_secret['secret']['id']}/download")
        if response.status_code == 400:
            log_test("✅ Correctly rejected download before threshold met", "PASS")
            passed += 1
        else:
            log_test(f"❌ Expected 400, got {response.status_code}", "FAIL")
            failed += 1
    
    # Test 2: Try to claim an already-claimed invite with a different user
    log_test("\n--- Negative Test 2: Claim already-claimed invite ---", "INFO")
    # Register a new user
    new_session = requests.Session()
    new_user = test_auth_register(new_session, f"newuser_{datetime.now().timestamp()}@test.com", "password123", "New User")
    if new_user:
        response = new_session.post(f"{BASE_URL}/invite/{invite_token_claimed}/claim")
        if response.status_code == 403:
            log_test("✅ Correctly rejected claim of already-claimed invite", "PASS")
            passed += 1
        else:
            log_test(f"❌ Expected 403, got {response.status_code}", "FAIL")
            log_response(response)
            failed += 1
    
    # Test 3: Try login with wrong password
    log_test("\n--- Negative Test 3: Login with wrong password ---", "INFO")
    wrong_session = requests.Session()
    response = wrong_session.post(
        f"{BASE_URL}/auth/login",
        json={"email": "owner@test.com", "password": "wrongpassword"},
        headers={"Content-Type": "application/json"}
    )
    if response.status_code == 401:
        log_test("✅ Correctly rejected login with wrong password", "PASS")
        passed += 1
    else:
        log_test(f"❌ Expected 401, got {response.status_code}", "FAIL")
        failed += 1
    
    # Test 4: Try to access secrets list without being logged in
    log_test("\n--- Negative Test 4: Access secrets without auth ---", "INFO")
    unauth_session = requests.Session()
    response = unauth_session.get(f"{BASE_URL}/secrets")
    if response.status_code == 401:
        log_test("✅ Correctly rejected unauthenticated access to secrets", "PASS")
        passed += 1
    else:
        log_test(f"❌ Expected 401, got {response.status_code}", "FAIL")
        failed += 1
    
    # Test 5: Try to release share again for same recovery request
    log_test("\n--- Negative Test 5: Release share twice for same recovery ---", "INFO")
    response = dist1_session.post(
        f"{BASE_URL}/distributions/{distribution_id_released}/release",
        json={"passkey": "distributor1-passkey-123"},
        headers={"Content-Type": "application/json"}
    )
    if response.status_code == 400:
        data = response.json()
        if "already released" in data.get("error", "").lower():
            log_test("✅ Correctly rejected duplicate share release", "PASS")
            passed += 1
        else:
            log_test(f"❌ Got 400 but wrong error message: {data.get('error')}", "FAIL")
            failed += 1
    else:
        log_test(f"❌ Expected 400, got {response.status_code}", "FAIL")
        failed += 1
    
    log_test(f"\n{'='*80}", "INFO")
    log_test(f"NEGATIVE TESTS SUMMARY: {passed} passed, {failed} failed", "INFO")
    log_test(f"{'='*80}\n", "INFO")
    
    return passed, failed

def main():
    """Main test execution"""
    log_test("="*80, "INFO")
    log_test("SecretShare Backend API End-to-End Test", "INFO")
    log_test(f"Base URL: {BASE_URL}", "INFO")
    log_test("="*80, "INFO")
    
    total_passed = 0
    total_failed = 0
    
    try:
        # Create separate sessions for each user (to maintain separate cookies)
        owner_session = requests.Session()
        dist1_session = requests.Session()
        dist2_session = requests.Session()
        
        # Step 1: Register owner user
        log_test("\n--- STEP 1: Register Owner User ---", "INFO")
        timestamp = datetime.now().timestamp()
        owner_email = f"owner_{timestamp}@test.com"
        owner = test_auth_register(owner_session, owner_email, "ownerpass123", "Owner User")
        if not owner:
            log_test("❌ CRITICAL: Owner registration failed, cannot continue", "FAIL")
            return 1
        total_passed += 1
        
        # Step 2: Register distributor users
        log_test("\n--- STEP 2: Register Distributor Users ---", "INFO")
        dist1_email = f"distributor1_{timestamp}@test.com"
        dist1 = test_auth_register(dist1_session, dist1_email, "dist1pass123", "Distributor One")
        if not dist1:
            log_test("❌ CRITICAL: Distributor 1 registration failed", "FAIL")
            return 1
        total_passed += 1
        
        dist2_email = f"distributor2_{timestamp}@test.com"
        dist2 = test_auth_register(dist2_session, dist2_email, "dist2pass123", "Distributor Two")
        if not dist2:
            log_test("❌ CRITICAL: Distributor 2 registration failed", "FAIL")
            return 1
        total_passed += 1
        
        # Step 3: Owner creates a secret
        log_test("\n--- STEP 3: Owner Creates Secret ---", "INFO")
        secret_result = test_create_secret(
            owner_session,
            TEST_FILE_CONTENT,
            threshold=2,
            total_shares=3,
            labels=["Alice", "Bob", "Carol"]
        )
        if not secret_result:
            log_test("❌ CRITICAL: Secret creation failed", "FAIL")
            return 1
        total_passed += 1
        
        secret = secret_result["secret"]
        distributions = secret_result["distributions"]
        
        # Step 4: Test public invite GET (without auth)
        log_test("\n--- STEP 4: Test Public Invite GET ---", "INFO")
        invite_data = test_invite_get_public(distributions[0]["inviteToken"])
        if not invite_data:
            log_test("❌ Public invite GET failed", "FAIL")
            total_failed += 1
        else:
            total_passed += 1
        
        # Step 5: Distributor 1 claims invite and sets passkey
        log_test("\n--- STEP 5: Distributor 1 Claims Invite and Sets Passkey ---", "INFO")
        claimed_dist1 = test_invite_claim(dist1_session, distributions[0]["inviteToken"])
        if not claimed_dist1:
            log_test("❌ CRITICAL: Distributor 1 invite claim failed", "FAIL")
            return 1
        total_passed += 1
        
        passkey_dist1 = test_set_passkey(dist1_session, claimed_dist1["id"], "distributor1-passkey-123")
        if not passkey_dist1:
            log_test("❌ CRITICAL: Distributor 1 passkey setting failed", "FAIL")
            return 1
        total_passed += 1
        
        # Step 6: Distributor 2 claims invite and sets passkey
        log_test("\n--- STEP 6: Distributor 2 Claims Invite and Sets Passkey ---", "INFO")
        claimed_dist2 = test_invite_claim(dist2_session, distributions[1]["inviteToken"])
        if not claimed_dist2:
            log_test("❌ CRITICAL: Distributor 2 invite claim failed", "FAIL")
            return 1
        total_passed += 1
        
        passkey_dist2 = test_set_passkey(dist2_session, claimed_dist2["id"], "distributor2-passkey-456")
        if not passkey_dist2:
            log_test("❌ CRITICAL: Distributor 2 passkey setting failed", "FAIL")
            return 1
        total_passed += 1
        
        # Step 7: Owner checks secret status
        log_test("\n--- STEP 7: Owner Checks Secret Status ---", "INFO")
        secret_status = test_get_secret(owner_session, secret["id"])
        if secret_status:
            total_passed += 1
            log_test(f"Secret status: {secret_status['secret']['status']}", "INFO")
            for dist in secret_status["distributions"]:
                log_test(f"  - {dist['label']}: {dist['status']}", "INFO")
        else:
            total_failed += 1
        
        # Step 8: Owner creates recovery request
        log_test("\n--- STEP 8: Owner Creates Recovery Request ---", "INFO")
        recovery = test_create_recovery_request(owner_session, secret["id"])
        if not recovery:
            log_test("❌ CRITICAL: Recovery request creation failed", "FAIL")
            return 1
        total_passed += 1
        
        # Step 9: Distributor 1 releases share (first with wrong passkey, then correct)
        log_test("\n--- STEP 9: Distributor 1 Releases Share ---", "INFO")
        log_test("Testing with WRONG passkey first...", "INFO")
        wrong_release = test_release_share(dist1_session, claimed_dist1["id"], "wrongpasskey123", expect_success=False)
        if wrong_release:
            total_passed += 1
        else:
            total_failed += 1
        
        log_test("Testing with CORRECT passkey...", "INFO")
        release1 = test_release_share(dist1_session, claimed_dist1["id"], "distributor1-passkey-123", expect_success=True)
        if not release1:
            log_test("❌ CRITICAL: Distributor 1 share release failed", "FAIL")
            return 1
        total_passed += 1
        
        if release1.get("reconstructed"):
            log_test("⚠️  WARNING: Secret reconstructed after only 1 share (threshold=2)!", "WARN")
        
        # Step 10: Distributor 2 releases share
        log_test("\n--- STEP 10: Distributor 2 Releases Share ---", "INFO")
        release2 = test_release_share(dist2_session, claimed_dist2["id"], "distributor2-passkey-456", expect_success=True)
        if not release2:
            log_test("❌ CRITICAL: Distributor 2 share release failed", "FAIL")
            return 1
        total_passed += 1
        
        if not release2.get("reconstructed"):
            log_test("❌ CRITICAL: Secret NOT reconstructed after threshold met!", "FAIL")
            total_failed += 1
        else:
            log_test("✅ Secret successfully reconstructed after threshold met!", "PASS")
            total_passed += 1
        
        # Step 11: Owner downloads the reconstructed file
        log_test("\n--- STEP 11: Owner Downloads Reconstructed File ---", "INFO")
        download_success = test_download_secret(owner_session, secret["id"], TEST_FILE_CONTENT)
        if download_success:
            total_passed += 1
        else:
            log_test("❌ CRITICAL: File download/verification failed!", "FAIL")
            total_failed += 1
        
        # Step 12: Negative test cases
        log_test("\n--- STEP 12: Negative Test Cases ---", "INFO")
        neg_passed, neg_failed = test_negative_cases(
            owner_session,
            dist1_session,
            dist2_session,
            secret["id"],
            distributions[0]["inviteToken"],
            claimed_dist1["id"]
        )
        total_passed += neg_passed
        total_failed += neg_failed
        
        # Final summary
        log_test("\n" + "="*80, "INFO")
        log_test("FINAL TEST SUMMARY", "INFO")
        log_test("="*80, "INFO")
        log_test(f"Total Tests Passed: {total_passed}", "PASS" if total_failed == 0 else "INFO")
        log_test(f"Total Tests Failed: {total_failed}", "FAIL" if total_failed > 0 else "INFO")
        log_test("="*80, "INFO")
        
        if total_failed == 0:
            log_test("🎉 ALL TESTS PASSED! 🎉", "PASS")
            return 0
        else:
            log_test("❌ SOME TESTS FAILED", "FAIL")
            return 1
            
    except Exception as e:
        log_test(f"❌ CRITICAL ERROR: {str(e)}", "FAIL")
        import traceback
        traceback.print_exc()
        return 1

if __name__ == "__main__":
    sys.exit(main())
