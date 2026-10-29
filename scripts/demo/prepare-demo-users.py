#!/usr/bin/env python3
"""
Prepare Demo Users - Create test users and get authentication tokens

This script:
1. Registers 2 test users (demo-user1@byebut.test, demo-user2@byebut.test)
2. Logs in to get authentication tokens
3. Saves tokens to .env for use in other demo scripts

Usage:
    python prepare-demo-users.py --backend http://localhost:3002
"""

import json
import os
import sys
import argparse
from datetime import datetime

try:
    import requests
except ImportError:
    print("Error: requests not installed. Run: pip install requests")
    sys.exit(1)

def register_user(backend_url: str, email: str, password: str, display_name: str) -> dict:
    """Register a new user"""
    url = f"{backend_url}/api/auth/register"
    payload = {
        "email": email,
        "password": password,
        "displayName": display_name,
    }
    
    response = requests.post(url, json=payload, timeout=10)
    
    if response.status_code in (200, 201):
        data = response.json()
        print(f"✅ User {email} registered successfully")
        return data
    elif response.status_code == 409:
        print(f"ℹ️  User {email} already exists, will login instead")
        return None
    else:
        print(f"❌ Failed to register {email}: {response.status_code} {response.text}")
        return None

def login_user(backend_url: str, email: str, password: str) -> dict:
    """Login to get authentication token"""
    url = f"{backend_url}/api/auth/login"
    payload = {
        "email": email,
        "password": password,
    }
    
    response = requests.post(url, json=payload, timeout=10)
    
    if response.status_code == 200:
        data = response.json()
        print(f"✅ User {email} logged in successfully")
        return data
    else:
        print(f"❌ Failed to login {email}: {response.status_code} {response.text}")
        return None

def main():
    parser = argparse.ArgumentParser(description="Prepare demo users and get tokens")
    parser.add_argument("--backend", default="http://localhost:3002", help="Backend URL")
    args = parser.parse_args()

    backend_url = args.backend.rstrip('/')
    
    print("=" * 70)
    print("ByeBut Demo: Prepare Test Users")
    print(f"Backend: {backend_url}")
    print("=" * 70)
    
    # User credentials
    users = [
        {
            "email": "demo-user1@byebut.test",
            "password": "DemoPass123!",
            "display_name": "Demo User 1",
        },
        {
            "email": "demo-user2@byebut.test",
            "password": "DemoPass123!",
            "display_name": "Demo User 2",
        },
    ]
    
    tokens = {}
    
    for user in users:
        email = user["email"]
        password = user["password"]
        display_name = user["display_name"]
        
        # Try to register (may fail if already exists)
        register_user(backend_url, email, password, display_name)
        
        # Login to get token
        login_data = login_user(backend_url, email, password)
        
        if login_data and "token" in login_data:
            tokens[email] = login_data["token"]
            print(f"   Token: {login_data['token'][:30]}...")
        else:
            print(f"   ❌ Failed to get token for {email}")
            sys.exit(1)
    
    # Save tokens to .env file
    env_file = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env.demo")
    
    with open(env_file, "w") as f:
        f.write(f"# Demo User Tokens - Generated {datetime.now().isoformat()}\n")
        f.write(f"DEMO_USER1_TOKEN={tokens['demo-user1@byebut.test']}\n")
        f.write(f"DEMO_USER2_TOKEN={tokens['demo-user2@byebut.test']}\n")
        f.write(f"BACKEND_URL={backend_url}\n")
    
    print("=" * 70)
    print(f"✅ Tokens saved to {env_file}")
    print("=" * 70)
    print("\nTo use these tokens in other scripts:")
    print("  export $(cat .env.demo | xargs)")
    print("\nOr load them in Python:")
    print("  from dotenv import load_dotenv")
    print("  load_dotenv('.env.demo')")

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[INTERRUPTED] Script stopped by user")
        sys.exit(0)
    except Exception as e:
        print(f"\n[FATAL] {str(e)}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)
