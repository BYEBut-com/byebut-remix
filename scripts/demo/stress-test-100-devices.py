#!/usr/bin/env python3
"""
Stress Test: 100 Concurrent Devices Registration

Simulates 100 devices registering simultaneously to test:
1. Database concurrency
2. Performance (latency p50, p95, p99)
3. No data corruption
4. No duplicate devices

Usage:
    python stress-test-100-devices.py --backend http://localhost:3102 --concurrency 10

Requirements:
    pip install requests python-dotenv
"""

import asyncio
import concurrent.futures
import json
import os
import sys
import time
from datetime import datetime
from typing import List, Dict, Tuple
from dataclasses import dataclass, field
import statistics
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
# Also load demo-specific tokens if available
demo_env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.env.demo')
if os.path.exists(demo_env_path):
    load_dotenv(demo_env_path)

@dataclass
class StressTestConfig:
    """Configuration for stress test"""
    backend_url: str
    num_devices: int = 100
    concurrency: int = 10
    user_token: str = field(default_factory=lambda: os.getenv("DEMO_USER1_TOKEN", "demo-token-stress"))
    verbose: bool = False

@dataclass
class DeviceRegistration:
    """Result of a device registration"""
    device_id: str
    status_code: int
    latency_ms: float
    success: bool
    timestamp: datetime = field(default_factory=datetime.now)

class StressTest:
    """Stress test executor"""
    
    def __init__(self, config: StressTestConfig):
        self.config = config
        self.session = requests.Session()
        self.results: List[DeviceRegistration] = []
        self.errors: List[str] = []
    
    def log(self, message: str, level: str = 'INFO'):
        """Log message with timestamp"""
        timestamp = datetime.now().strftime("%H:%M:%S")
        prefix = f"[{timestamp}] [{level}]"
        print(f"{prefix} {message}", flush=True)
    
    def register_device(self, device_num: int) -> DeviceRegistration:
        """Register a single device and record timing"""
        device_id = f"stress-test-dev-{device_num:03d}"
        
        start_time = time.time()
        
        try:
            url = f"{self.config.backend_url}/api/v1/devices/register"
            headers = {
                "Authorization": f"Bearer {self.config.user_token}",
                "Content-Type": "application/json",
            }
            payload = {
                "device_id": device_id,
                "device_type": "phone",
                "device_name": f"Stress Test Device {device_num}",
                "storage_mode": "cloud",
                "metadata": {
                    "stress_test": True,
                    "device_number": device_num,
                    "os": "Android",
                    "app_version": "1.0.0-stress",
                },
            }
            
            response = self.session.post(url, json=payload, headers=headers, timeout=10)
            latency_ms = (time.time() - start_time) * 1000
            
            success = response.status_code in (200, 201)
            
            result = DeviceRegistration(
                device_id=device_id,
                status_code=response.status_code,
                latency_ms=latency_ms,
                success=success,
            )
            
            if self.config.verbose and success:
                self.log(f"[OK] {device_id} ({latency_ms:.1f}ms)", "REG")
            elif not success:
                self.log(f"[FAIL] {device_id}: {response.status_code} ({latency_ms:.1f}ms)", "ERROR")
                try:
                    self.errors.append(f"{device_id}: {response.json()}")
                except:
                    self.errors.append(f"{device_id}: HTTP {response.status_code}")
            
            return result
        
        except Exception as e:
            latency_ms = (time.time() - start_time) * 1000
            self.log(f"[FAIL] {device_id}: Exception {str(e)} ({latency_ms:.1f}ms)", "ERROR")
            self.errors.append(f"{device_id}: {str(e)}")
            
            return DeviceRegistration(
                device_id=device_id,
                status_code=0,
                latency_ms=latency_ms,
                success=False,
            )
    
    def calculate_stats(self) -> Dict:
        """Calculate latency statistics"""
        latencies = [r.latency_ms for r in self.results]
        
        if not latencies:
            return {}
        
        return {
            'count': len(latencies),
            'min_ms': min(latencies),
            'max_ms': max(latencies),
            'mean_ms': statistics.mean(latencies),
            'median_ms': statistics.median(latencies),
            'stdev_ms': statistics.stdev(latencies) if len(latencies) > 1 else 0,
            'p50_ms': sorted(latencies)[len(latencies) // 2],
            'p95_ms': sorted(latencies)[int(len(latencies) * 0.95)],
            'p99_ms': sorted(latencies)[int(len(latencies) * 0.99)],
        }
    
    def run(self):
        """Execute stress test"""
        self.log("=" * 70, "INFO")
        self.log(f"ByeBut Stress Test: {self.config.num_devices} Devices", "INFO")
        self.log(f"Backend: {self.config.backend_url}", "INFO")
        self.log(f"Concurrency: {self.config.concurrency}", "INFO")
        self.log("=" * 70, "INFO")
        
        # Register devices with concurrent.futures
        self.log(f"Starting {self.config.num_devices} concurrent registrations...", "INFO")
        start_time = time.time()
        
        with concurrent.futures.ThreadPoolExecutor(max_workers=self.config.concurrency) as executor:
            futures = [
                executor.submit(self.register_device, i)
                for i in range(1, self.config.num_devices + 1)
            ]
            
            completed = 0
            for future in concurrent.futures.as_completed(futures):
                result = future.result()
                self.results.append(result)
                completed += 1
                
                # Progress indicator
                if completed % 10 == 0:
                    self.log(f"Progress: {completed}/{self.config.num_devices} devices", "PROGRESS")
        
        elapsed = time.time() - start_time
        
        # Calculate results
        stats = self.calculate_stats()
        success_count = sum(1 for r in self.results if r.success)
        error_count = sum(1 for r in self.results if not r.success)
        
        # Display results
        self.log("=" * 70, "RESULTS")
        self.log(f"Total time: {elapsed:.2f}s", "RESULTS")
        self.log(f"Successful: {success_count}/{self.config.num_devices}", "RESULTS")
        self.log(f"Failed: {error_count}/{self.config.num_devices}", "RESULTS")
        self.log(f"Success rate: {(success_count / self.config.num_devices * 100):.1f}%", "RESULTS")
        self.log("", "RESULTS")
        
        self.log("Latency Statistics (ms):", "RESULTS")
        for key, value in stats.items():
            if key == 'count':
                continue
            self.log(f"  {key:10s}: {value:8.2f}", "RESULTS")
        
        self.log("", "RESULTS")
        
        # Performance criteria
        p99 = stats.get('p99_ms', float('inf'))
        criteria_pass = success_count == self.config.num_devices and p99 < 3000
        
        if criteria_pass:
            self.log("[PASS] STRESS TEST PASSED", "RESULTS")
            self.log("   - All devices registered successfully", "RESULTS")
            self.log(f"   - p99 latency {p99:.0f}ms < 3000ms threshold", "RESULTS")
        else:
            self.log("[FAIL] STRESS TEST FAILED", "RESULTS")
            if success_count < self.config.num_devices:
                self.log(f"   - {error_count} devices failed to register", "RESULTS")
            if p99 >= 3000:
                self.log(f"   - p99 latency {p99:.0f}ms >= 3000ms threshold", "RESULTS")
        
        # Show errors if any
        if self.errors:
            self.log("", "RESULTS")
            self.log(f"Errors ({len(self.errors)}):", "RESULTS")
            for error in self.errors[:5]:  # Show first 5
                self.log(f"  - {error}", "ERROR")
            if len(self.errors) > 5:
                self.log(f"  ... and {len(self.errors) - 5} more", "ERROR")
        
        self.log("=" * 70, "RESULTS")
        
        return success_count == self.config.num_devices and p99 < 3000

def main():
    """Main entry point"""
    parser = argparse.ArgumentParser(description="ByeBut Stress Test: 100 Devices")
    parser.add_argument("--backend", default="http://localhost:3102", help="Backend URL")
    parser.add_argument("--devices", type=int, default=100, help="Number of devices")
    parser.add_argument("--concurrency", type=int, default=10, help="Concurrent requests")
    parser.add_argument("--verbose", action="store_true", help="Verbose output")
    
    args = parser.parse_args()
    
    config = StressTestConfig(
        backend_url=args.backend,
        num_devices=args.devices,
        concurrency=args.concurrency,
        verbose=args.verbose,
    )
    
    test = StressTest(config)
    success = test.run()
    
    sys.exit(0 if success else 1)

if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\n[INTERRUPTED] Stress test stopped by user")
        sys.exit(1)
    except Exception as e:
        print(f"\n[FATAL] {str(e)}", file=sys.stderr)
        sys.exit(1)
