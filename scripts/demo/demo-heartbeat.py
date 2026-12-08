#!/usr/bin/env python3
"""
Demo Heartbeat Simulator - ByeBut Device Heartbeat Flow

Simulates 2 devices (belonging to 2 different users) sending heartbeats
for 5 minutes, demonstrating:
1. Device registration
2. Periodic heartbeat sending
3. Database updates
4. RLS isolation (User 1 ≠ User 2)

Usage:
    python demo-heartbeat.py --backend http://localhost:3102 --duration 300

Requirements:
    pip install requests python-dotenv
"""

import asyncio
import json
import os
import sys
import time
from datetime import datetime
from typing import Optional
from dataclasses import dataclass
import argparse

try:
    import requests
    from dotenv import load_dotenv
except ImportError:
    print("Error: Missing required packages. Install with:")
    print("  pip install requests python-dotenv")
    sys.exit(1)

# Load environment variables
load_dotenv()

@dataclass
class DemoConfig:
    """Configuration for demo simulation"""
    backend_url: str
    duration_seconds: int = 300  # 5 minutes
    heartbeat_interval_seconds: int = 10
    user1_email: str = "demo-user1@byebut.test"
    user2_email: str = "demo-user2@byebut.test"
    user1_password: str = "DemoPass123!"
    user2_password: str = "DemoPass123!"
    device1_id: str = "demo-phone-u1"
    device2_id: str = "demo-phone-u2"
    verbose: bool = False

class DemoClient:
    """Client for demo API interactions"""
    
    def __init__(self, config: DemoConfig):
        self.config = config
        self.session = requests.Session()
        self.user1_token: Optional[str] = None
        self.user2_token: Optional[str] = None
        self.stats = {
            'registrations': 0,
            'heartbeats': 0,
            'errors': 0,
            'start_time': datetime.now(),
        }
    
    def log(self, message: str, level: str = 'INFO'):
        """Log message with timestamp"""
        timestamp = datetime.now().strftime("%H:%M:%S")
        prefix = f"[{timestamp}] [{level}]"
        print(f"{prefix} {message}")
    
    def register_device(self, token: str, device_id: str, user_num: int) -> bool:
        """Register a device"""
        try:
            url = f"{self.config.backend_url}/api/v1/devices/register"
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            payload = {
                "device_id": device_id,
                "device_type": "phone",
                "device_name": f"Demo Phone User {user_num}",
                "storage_mode": "cloud",
                "metadata": {
                    "demo": True,
                    "os": "iOS",
                    "app_version": "1.0.0-demo",
                },
            }
            
            response = self.session.post(url, json=payload, headers=headers, timeout=5)
            
            if response.status_code in (200, 201):
                data = response.json()
                self.log(f"✅ Device {device_id} registered (User {user_num})", "REG")
                self.stats['registrations'] += 1
                return True
            else:
                self.log(f"❌ Failed to register {device_id}: {response.status_code} {response.text}", "ERROR")
                self.stats['errors'] += 1
                return False
        
        except Exception as e:
            self.log(f"❌ Exception registering {device_id}: {str(e)}", "ERROR")
            self.stats['errors'] += 1
            return False
    
    def send_heartbeat(self, token: str, device_id: str, user_num: int, battery: int) -> bool:
        """Send a heartbeat for a device"""
        try:
            url = f"{self.config.backend_url}/api/v1/devices/heartbeat"
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            payload = {
                "device_id": device_id,
                "status": "online",
                "battery_level": battery,
                "metadata": {
                    "timestamp": datetime.utcnow().isoformat(),
                    "signal_strength": -70 + (user_num % 20),
                    "memory_mb": 2048 + (user_num % 512),
                },
            }
            
            response = self.session.post(url, json=payload, headers=headers, timeout=5)
            
            if response.status_code == 200:
                if self.config.verbose:
                    self.log(f"💓 Heartbeat from {device_id} (battery: {battery}%)", "HB")
                self.stats['heartbeats'] += 1
                return True
            else:
                self.log(f"❌ Heartbeat failed for {device_id}: {response.status_code}", "ERROR")
                self.stats['errors'] += 1
                return False
        
        except Exception as e:
            self.log(f"❌ Exception in heartbeat {device_id}: {str(e)}", "ERROR")
            self.stats['errors'] += 1
            return False
    
    def verify_rls(self, token: str, user_num: int) -> bool:
        """Verify RLS: user should only see their own devices"""
        try:
            url = f"{self.config.backend_url}/api/v1/devices/list"
            headers = {
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
            }
            
            response = self.session.get(url, headers=headers, timeout=5)
            
            if response.status_code == 200:
                data = response.json()
                devices = data.get('devices', [])
                device_ids = [d['device_id'] for d in devices]
                
                if user_num == 1:
                    expected = self.config.device1_id
                    unexpected = self.config.device2_id
                else:
                    expected = self.config.device2_id
                    unexpected = self.config.device1_id
                
                if expected in device_ids and unexpected not in device_ids:
                    self.log(f"✅ RLS verified for User {user_num}: sees {expected}, NOT {unexpected}", "RLS")
                    return True
                else:
                    self.log(f"❌ RLS FAILED for User {user_num}: saw {device_ids}", "ERROR")
                    return False
            else:
                self.log(f"❌ Failed to list devices: {response.status_code}", "ERROR")
                return False
        
        except Exception as e:
            self.log(f"❌ Exception in RLS check: {str(e)}", "ERROR")
            return False
    
    async def simulate_heartbeat_flow(self):
        """Main simulation loop"""
        self.log("=" * 60, "INFO")
        self.log("ByeBut Demo: Heartbeat Simulation", "INFO")
        self.log(f"Backend: {self.config.backend_url}", "INFO")
        self.log(f"Duration: {self.config.duration_seconds}s", "INFO")
        self.log(f"Heartbeat interval: {self.config.heartbeat_interval_seconds}s", "INFO")
        self.log("=" * 60, "INFO")
        
        # Simulate fixed tokens (in real demo, would auth first)
        # For now, assume tokens are provided via env or hardcoded
        self.user1_token = os.getenv("DEMO_USER1_TOKEN", "demo-token-user1")
        self.user2_token = os.getenv("DEMO_USER2_TOKEN", "demo-token-user2")
        
        self.log(f"User 1 token: {self.user1_token[:20]}...", "INFO")
        self.log(f"User 2 token: {self.user2_token[:20]}...", "INFO")
        
        # Register devices
        self.log("Registering devices...", "INFO")
        self.register_device(self.user1_token, self.config.device1_id, 1)
        self.register_device(self.user2_token, self.config.device2_id, 2)
        
        # RLS check (initial)
        self.log("Verifying RLS isolation...", "INFO")
        self.verify_rls(self.user1_token, 1)
        self.verify_rls(self.user2_token, 2)
        
        # Heartbeat loop
        self.log("Starting heartbeat simulation...", "INFO")
        start_time = time.time()
        heartbeat_count = 0
        
        while (time.time() - start_time) < self.config.duration_seconds:
            # Send heartbeats
            battery1 = max(20, 100 - int((time.time() - start_time) / 3))  # Simulate battery drain
            battery2 = max(20, 95 - int((time.time() - start_time) / 3.5))
            
            self.send_heartbeat(self.user1_token, self.config.device1_id, 1, battery1)
            self.send_heartbeat(self.user2_token, self.config.device2_id, 2, battery2)
            
            heartbeat_count += 1
            
            # Periodic RLS check
            if heartbeat_count % 3 == 0:
                self.verify_rls(self.user1_token, 1)
                self.verify_rls(self.user2_token, 2)
            
            # Sleep before next heartbeat
            await asyncio.sleep(self.config.heartbeat_interval_seconds)
        
        # Final stats
        self.log("=" * 60, "INFO")
        self.log("Demo Complete!", "INFO")
        elapsed = time.time() - self.stats['start_time'].timestamp()
        self.log(f"Duration: {elapsed:.1f}s", "INFO")
        self.log(f"Registrations: {self.stats['registrations']}", "INFO")
        self.log(f"Heartbeats: {self.stats['heartbeats']}", "INFO")
        self.log(f"Errors: {self.stats['errors']}", "INFO")
        self.log("=" * 60, "INFO")

async def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description="ByeBut Demo Heartbeat Simulator")
    parser.add_argument("--backend", default="http://localhost:3102", help="Backend URL")
    parser.add_argument("--duration", type=int, default=300, help="Duration in seconds")
    parser.add_argument("--interval", type=int, default=10, help="Heartbeat interval in seconds")
    parser.add_argument("--verbose", action="store_true", help="Verbose output")
    
    args = parser.parse_args()
    
    config = DemoConfig(
        backend_url=args.backend,
        duration_seconds=args.duration,
        heartbeat_interval_seconds=args.interval,
        verbose=args.verbose,
    )
    
    client = DemoClient(config)
    await client.simulate_heartbeat_flow()

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[INTERRUPTED] Demo stopped by user")
        sys.exit(0)
    except Exception as e:
        print(f"\n[FATAL] {str(e)}", file=sys.stderr)
        sys.exit(1)
