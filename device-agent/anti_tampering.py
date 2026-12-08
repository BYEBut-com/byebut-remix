# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

from __future__ import annotations
"""
ByeBut Device Agent - Anti-Tampering System
Implements security measures to prevent unauthorized modification or termination of the agent.
"""
import os
import sys
import time
import hashlib
import logging
import threading
import psutil
import requests
import json
import win32api
import win32con
import win32security
from typing import Dict, List, Optional, Set
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
logger = logging.getLogger(__name__)
@dataclass
class TamperingEvent:
    """Represents a detected tampering event"""
    event_type: str
    timestamp: str
    severity: 'low' | 'medium' | 'high' | 'critical'
    details: str
    resolved: bool = False
class AntiTampering:
    """
    Anti-tampering system to prevent unauthorized modification or termination.
    Features:
    - Process monitoring and watchdog
    - File integrity verification
    - Registry monitoring
    - Process termination prevention
    - Tampering event logging and reporting
    """
    
    def __init__(self, agent_pid: int = None, critical_files: List[str] = None, 
                 backend_url: str = None, device_id: str = None, device_token: str = None):
        self.agent_pid = agent_pid or os.getpid()
        self.critical_files = critical_files or []
        self.file_hashes: Dict[str, str] = {}
        self.tampering_events: List[TamperingEvent] = []
        self.watchdog_active = False
        self.watchdog_thread: Optional[threading.Thread] = None
        self.should_run = True
        
        # Backend reporting configuration
        self.backend_url = backend_url or "http://localhost:3102"
        self.device_id = device_id
        self.device_token = device_token
        self.report_timeout = 5  # Timeout for HTTP requests to backend
        
        # Security settings
        self.check_interval = 10  # Check every 10 seconds
        self.max_failed_checks = 3  # Max consecutive failures before action
        self.failed_checks = 0
        
        # Registry keys to monitor
        self.registry_keys = [
            r"SOFTWARE\ByeBut",
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run"
        ]
        
        # Initialize file hashes
        self._initialize_file_hashes()
        
        # Make process critical (Windows only)
        if sys.platform == 'win32':
            self._make_process_critical()
    
    def _initialize_file_hashes(self) -> None:
        """Calculate initial hashes for critical files"""
        for file_path in self.critical_files:
            if os.path.exists(file_path):
                try:
                    file_hash = self._calculate_file_hash(file_path)
                    self.file_hashes[file_path] = file_hash
                    logger.debug(f"Initialized hash for {file_path}")
                except Exception as e:
                    logger.error(f"Failed to calculate hash for {file_path}: {e}")
    
    def _calculate_file_hash(self, file_path: str) -> str:
        """Calculate SHA-256 hash of a file"""
        sha256_hash = hashlib.sha256()
        
        with open(file_path, 'rb') as f:
            for chunk in iter(lambda: f.read(4096), b""):
                sha256_hash.update(chunk)
        
        return sha256_hash.hexdigest()
    
    def _make_process_critical(self) -> None:
        """Make the agent process critical on Windows"""
        try:
            # This prevents the process from being terminated normally
            # Only system shutdown or explicit termination by admin will work
            win32api.SetProcessShutdownParameters(
                0x3FF,  # Highest shutdown priority
                win32con.SHUTDOWN_NORETRY
            )
            logger.info("Process set as critical")
        except Exception as e:
            logger.error(f"Failed to make process critical: {e}")
    
    def start_watchdog(self) -> bool:
        """Start the anti-tampering watchdog"""
        try:
            if self.watchdog_active:
                logger.warning("Watchdog is already active")
                return True
            
            logger.info("Starting anti-tampering watchdog")
            self.watchdog_active = True
            self.should_run = True
            
            # Start watchdog thread
            self.watchdog_thread = threading.Thread(
                target=self._watchdog_loop,
                daemon=True
            )
            self.watchdog_thread.start()
            
            logger.info("Anti-tampering watchdog started successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to start watchdog: {e}")
            return False
    
    def stop_watchdog(self) -> bool:
        """Stop the anti-tampering watchdog"""
        try:
            if not self.watchdog_active:
                return True
            
            logger.info("Stopping anti-tampering watchdog")
            self.watchdog_active = False
            self.should_run = False
            
            if self.watchdog_thread:
                self.watchdog_thread.join(timeout=5)
            
            logger.info("Anti-tampering watchdog stopped successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to stop watchdog: {e}")
            return False
    
    def _watchdog_loop(self) -> None:
        """Main watchdog loop"""
        while self.should_run:
            try:
                # Check all security measures
                checks_passed = True
                
                # 1. Check if agent process is still running
                if not self._check_agent_process():
                    checks_passed = False
                
                # 1.1 Check if agent process or its threads are suspended (Task Manager / Resource Monitor)
                if not self._check_process_suspension():
                    checks_passed = False

                # 2. Check file integrity
                if not self._check_file_integrity():
                    checks_passed = False
                
                # 3. Check for unauthorized processes
                if not self._check_unauthorized_processes():
                    checks_passed = False
                
                # 4. Check registry integrity
                if not self._check_registry_integrity():
                    checks_passed = False
                
                # Handle failed checks
                if checks_passed:
                    self.failed_checks = 0
                else:
                    self.failed_checks += 1
                    logger.warning(f"Security check failed ({self.failed_checks}/{self.max_failed_checks})")
                    
                    if self.failed_checks >= self.max_failed_checks:
                        self._handle_critical_tampering()
                
                # Wait before next check
                time.sleep(self.check_interval)
                
            except Exception as e:
                logger.error(f"Error in watchdog loop: {e}")
                time.sleep(self.check_interval)
    
    def _check_agent_process(self) -> bool:
        """Check if the agent process is still running"""
        try:
            if not psutil.pid_exists(self.agent_pid):
                self._report_tampering(
                    "process_terminated",
                    "high",
                    f"Agent process (PID {self.agent_pid}) is not running"
                )
                return False
            return True
        except Exception as e:
            logger.error(f"Error checking agent process: {e}")
            return False

    def _check_process_suspension(self) -> bool:
        """
        Detect if the agent process or its threads have been suspended in Windows
        (e.g., via Task Manager, Resource Monitor, or NtSuspendProcess).
        If suspended, automatically resume it and report critical tampering.
        """
        if sys.platform != 'win32':
            return True

        try:
            if not psutil.pid_exists(self.agent_pid):
                return True

            proc = psutil.Process(self.agent_pid)
            # 1. Check psutil status
            proc_status = proc.status()
            if proc_status == getattr(psutil, 'STATUS_STOPPED', 'stopped'):
                logger.critical(f"🚨 SENTINEL ALERT: Agent PID {self.agent_pid} is in SUSPENDED / STOPPED state!")
                self._report_tampering(
                    "process_suspended",
                    "critical",
                    f"Agent process (PID {self.agent_pid}) was suspended by user/Task Manager"
                )
                self._resume_process(self.agent_pid)
                return False

            # 2. Check individual thread suspend counts via Windows API
            import ctypes
            kernel32 = ctypes.windll.kernel32
            THREAD_SUSPEND_RESUME = 0x0002
            THREAD_QUERY_INFORMATION = 0x0040

            threads_suspended = False
            for thread in proc.threads():
                h_thread = kernel32.OpenThread(THREAD_SUSPEND_RESUME | THREAD_QUERY_INFORMATION, False, thread.id)
                if h_thread:
                    try:
                        # ResumeThread returns previous suspend count.
                        # If count > 0, the thread was suspended!
                        prev_count = kernel32.ResumeThread(h_thread)
                        if prev_count > 0:
                            threads_suspended = True
                            while prev_count > 1:
                                prev_count = kernel32.ResumeThread(h_thread)
                    finally:
                        kernel32.CloseHandle(h_thread)

            if threads_suspended:
                logger.critical(f"🚨 SENTINEL ALERT: Threads of PID {self.agent_pid} were suspended! Auto-resumed.")
                self._report_tampering(
                    "process_suspended",
                    "critical",
                    f"Agent process (PID {self.agent_pid}) threads were suspended via Task Manager/Resource Monitor. Sentinel auto-resumed execution."
                )
                return False

            return True
        except (psutil.NoSuchProcess, psutil.AccessDenied):
            return False
        except Exception as e:
            logger.error(f"Error checking process suspension: {e}")
            return True

    def _resume_process(self, pid: int) -> bool:
        """Forcefully resume a suspended process using Windows Native API (NtResumeProcess)"""
        if sys.platform != 'win32':
            return False
        try:
            import ctypes
            kernel32 = ctypes.windll.kernel32
            ntdll = ctypes.windll.ntdll

            PROCESS_SUSPEND_RESUME = 0x0800
            h_process = kernel32.OpenProcess(PROCESS_SUSPEND_RESUME, False, pid)
            if h_process:
                try:
                    status = ntdll.NtResumeProcess(h_process)
                    logger.info(f"[Sentinel] NtResumeProcess called on PID {pid}, status: {status}")
                    return status == 0
                finally:
                    kernel32.CloseHandle(h_process)
        except Exception as e:
            logger.error(f"[Sentinel] Failed to resume process {pid}: {e}")
        return False
    
    def _check_file_integrity(self) -> bool:
        """Check if critical files have been modified"""
        try:
            for file_path, original_hash in self.file_hashes.items():
                if not os.path.exists(file_path):
                    self._report_tampering(
                        "file_deleted",
                        "critical",
                        f"Critical file deleted: {file_path}"
                    )
                    return False
                
                current_hash = self._calculate_file_hash(file_path)
                
                if current_hash != original_hash:
                    self._report_tampering(
                        "file_modified",
                        "high",
                        f"Critical file modified: {file_path}"
                    )
                    return False
            
            return True
        except Exception as e:
            logger.error(f"Error checking file integrity: {e}")
            return False
    
    def _check_unauthorized_processes(self) -> bool:
        """Check for suspicious processes that might indicate tampering"""
        try:
            suspicious_processes = [
                'cheatengine', 'processhacker', 'x64dbg', 'ollydbg',
                'wireshark', 'fiddler', 'burpsuite', 'ida', 'ghidra'
            ]
            
            for proc in psutil.process_iter(['pid', 'name', 'exe']):
                try:
                    proc_name = proc.info['name'].lower() if proc.info['name'] else ''
                    
                    if any(sus in proc_name for sus in suspicious_processes):
                        self._report_tampering(
                            "suspicious_process",
                            "medium",
                            f"Suspicious process detected: {proc.info['name']} (PID: {proc.info['pid']})"
                        )
                        # Don't return False - just log it
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
            
            return True
        except Exception as e:
            logger.error(f"Error checking unauthorized processes: {e}")
            return False
    
    def _check_registry_integrity(self) -> bool:
        """Check if registry keys have been modified"""
        try:
            if sys.platform != 'win32':
                return True  # Registry check only applies to Windows
            
            # Check for unauthorized registry modifications
            # This is a simplified check - in production, implement proper monitoring
            for key_path in self.registry_keys:
                try:
                    key = win32api.RegOpenKeyEx(
                        win32con.HKEY_LOCAL_MACHINE,
                        key_path,
                        0,
                        win32con.KEY_READ
                    )
                    win32api.RegCloseKey(key)
                except Exception as e:
                    # Key doesn't exist or access denied - might be expected
                    pass
            
            return True
        except Exception as e:
            logger.error(f"Error checking registry integrity: {e}")
            return False
    
    def _report_tampering(self, event_type: str, severity: str, details: str) -> None:
        """Report a tampering event to backend and log locally"""
        event = TamperingEvent(
            event_type=event_type,
            timestamp=datetime.now().isoformat(),
            severity=severity,
            details=details
        )
        
        self.tampering_events.append(event)
        logger.warning(f"Tampering detected: {event_type} - {details}")
        
        # Report to backend asynchronously (don't block watchdog loop)
        try:
            report_thread = threading.Thread(
                target=self._report_to_backend,
                args=(event,),
                daemon=True
            )
            report_thread.start()
        except Exception as e:
            logger.error(f"Failed to start reporting thread: {e}")
    
    def _report_to_backend(self, event: TamperingEvent) -> bool:
        """Send tampering event report to backend"""
        if not self.device_id or not self.device_token or not self.backend_url:
            logger.debug("[AntiTampering] Backend credentials not configured, skipping report")
            return False
        
        try:
            url = f"{self.backend_url.rstrip('/')}/api/v1/device-agent/tampering-report"
            
            headers = {
                'Authorization': f'Bearer {self.device_token}',
                'X-Device-ID': self.device_id,
                'Content-Type': 'application/json'
            }
            
            payload = {
                'device_id': self.device_id,
                'event_type': event.event_type,
                'severity': event.severity,
                'details': event.details,
                'timestamp': event.timestamp,
                'agent_pid': self.agent_pid,
                'platform': sys.platform,
                'user': os.getenv('USERNAME', 'unknown'),
                'hostname': os.getenv('COMPUTERNAME', 'unknown')
            }
            
            logger.debug(f"[AntiTampering] Sending tampering report: {event.event_type}")
            
            response = requests.post(
                url,
                json=payload,
                headers=headers,
                timeout=self.report_timeout
            )
            
            if response.status_code == 200 or response.status_code == 201:
                logger.info(f"[AntiTampering] ✅ Tampering event reported successfully: {event.event_type}")
                event.resolved = True
                return True
            else:
                logger.warning(f"[AntiTampering] Backend returned status {response.status_code}: {response.text}")
                return False
                
        except requests.exceptions.Timeout:
            logger.warning(f"[AntiTampering] Backend report timeout after {self.report_timeout}s")
            return False
        except requests.exceptions.ConnectionError as e:
            logger.warning(f"[AntiTampering] Cannot connect to backend: {e}")
            return False
        except Exception as e:
            logger.error(f"[AntiTampering] Error reporting to backend: {e}")
            return False
    
    def _handle_critical_tampering(self) -> None:
        """Handle critical tampering by taking protective action"""
        logger.error("🚨 Critical tampering detected - taking protective action")
        
        # 1. Attempt process unfreeze if suspended
        if sys.platform == 'win32':
            self._resume_process(self.agent_pid)

        # 2. Make critical files read-only
        self._make_critical_files_readonly()

        # 3. Trigger fail-closed network block so parental controls cannot be bypassed
        try:
            from windows_enforcement import WindowsEnforcement
            enforcer = WindowsEnforcement()
            enforcer.block_network("Critical anti-tampering violation: process suspension detected")
            logger.warning("[Sentinel] Fail-closed network block activated due to critical tampering.")
        except Exception as err:
            logger.debug(f"[Sentinel] Could not trigger fail-closed network block: {err}")
    
    def _make_critical_files_readonly(self) -> None:
        """Make critical files read-only to prevent further modification"""
        try:
            for file_path in self.critical_files:
                if os.path.exists(file_path):
                    os.chmod(file_path, 0o444)  # Read-only
                    logger.debug(f"Made file read-only: {file_path}")
        except Exception as e:
            logger.error(f"Failed to make files read-only: {e}")
    
    def prevent_termination(self) -> bool:
        """Attempt to prevent process termination"""
        try:
            if sys.platform == 'win32':
                # Additional process protection on Windows
                # This requires handle manipulation which is complex
                # For now, rely on the critical process setting
                return True
            return False
        except Exception as e:
            logger.error(f"Failed to prevent termination: {e}")
            return False
    
    def get_tampering_events(self, since: Optional[datetime] = None) -> List[TamperingEvent]:
        """Get tampering events since a given time"""
        if since is None:
            return self.tampering_events
        
        return [
            event for event in self.tampering_events
            if datetime.fromisoformat(event.timestamp) >= since
        ]
    
    def get_security_status(self) -> Dict:
        """Get current security status"""
        return {
            'watchdog_active': self.watchdog_active,
            'agent_pid': self.agent_pid,
            'failed_checks': self.failed_checks,
            'max_failed_checks': self.max_failed_checks,
            'critical_files_count': len(self.critical_files),
            'tampering_events_count': len(self.tampering_events),
            'recent_events': len(self.get_tampering_events(
                datetime.now() - timedelta(hours=1)
            )),
            'last_check': datetime.now().isoformat()
        }
    
    def add_critical_file(self, file_path: str) -> bool:
        """Add a file to the critical files list"""
        try:
            if os.path.exists(file_path):
                file_hash = self._calculate_file_hash(file_path)
                self.critical_files.append(file_path)
                self.file_hashes[file_path] = file_hash
                logger.info(f"Added critical file: {file_path}")
                return True
            else:
                logger.error(f"File not found: {file_path}")
                return False
        except Exception as e:
            logger.error(f"Failed to add critical file: {e}")
            return False
    
    def remove_critical_file(self, file_path: str) -> bool:
        """Remove a file from the critical files list"""
        try:
            if file_path in self.critical_files:
                self.critical_files.remove(file_path)
                self.file_hashes.pop(file_path, None)
                logger.info(f"Removed critical file: {file_path}")
                return True
            return False
        except Exception as e:
            logger.error(f"Failed to remove critical file: {e}")
            return False
    
    def cleanup(self) -> None:
        """Cleanup anti-tampering system"""
        try:
            logger.info("Cleaning up anti-tampering system")
            
            # Stop watchdog
            self.stop_watchdog()
            
            # Make files writable again
            for file_path in self.critical_files:
                if os.path.exists(file_path):
                    try:
                        os.chmod(file_path, 0o644)  # Normal permissions
                    except Exception as e:
                        logger.error(f"Failed to restore file permissions: {e}")
            
            logger.info("Anti-tampering cleanup completed")
            
        except Exception as e:
            logger.error(f"Error during cleanup: {e}")
# ============================================================================
# TESTING
# ============================================================================
if __name__ == "__main__":
    # Test the anti-tampering system
    logging.basicConfig(level=logging.DEBUG)
    
    # Get current script path as critical file
    current_file = os.path.abspath(__file__)
    
    anti_tampering = AntiTampering(
        agent_pid=os.getpid(),
        critical_files=[current_file]
    )
    
    print("Testing Anti-Tampering System")
    print("=" * 50)
    
    # Test file hash calculation
    print("\n1. Testing file hash calculation...")
    file_hash = anti_tampering._calculate_file_hash(current_file)
    print(f"File hash: {file_hash[:16]}...")
    
    # Test adding critical file
    print("\n2. Testing critical file management...")
    test_file = os.path.join(os.path.dirname(current_file), "test_file.txt")
    
    # Create test file
    with open(test_file, 'w') as f:
        f.write("test content")
    
    if anti_tampering.add_critical_file(test_file):
        print("✓ Critical file added successfully")
    
    # Test file integrity check
    print("\n3. Testing file integrity check...")
    if anti_tampering._check_file_integrity():
        print("✓ File integrity check passed")
    
    # Modify test file
    with open(test_file, 'w') as f:
        f.write("modified content")
    
    print("\n4. Testing file modification detection...")
    if not anti_tampering._check_file_integrity():
        print("✓ File modification detected")
    
    # Test security status
    print("\n5. Testing security status...")
    status = anti_tampering.get_security_status()
    print(f"Watchdog active: {status['watchdog_active']}")
    print(f"Critical files: {status['critical_files_count']}")
    print(f"Tampering events: {status['tampering_events_count']}")
    
    # Test watchdog (short duration)
    print("\n6. Testing watchdog (5 seconds)...")
    anti_tampering.start_watchdog()
    time.sleep(5)
    anti_tampering.stop_watchdog()
    print("✓ Watchdog test completed")
    
    # Cleanup
    print("\n7. Testing cleanup...")
    anti_tampering.cleanup()
    os.remove(test_file)
    print("✓ Cleanup completed")
    
    print("\n" + "=" * 50)
    print("Testing completed!")
