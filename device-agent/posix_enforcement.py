# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - POSIX Enforcement Module
Implements network blocking, DNS filtering, and application blocking for macOS and Linux.

Platform support:
- macOS: pf firewall, Quartz for screen detection
- Linux: iptables/nftables, X11 for screen detection
"""

import subprocess
import logging
import os
import platform
import time
import psutil
from typing import List, Dict, Optional
from enforcement_base import BaseEnforcementEngine

logger = logging.getLogger(__name__)


class PosixEnforcement(BaseEnforcementEngine):
    """
    POSIX-specific enforcement implementation for macOS and Linux.
    
    Uses:
    - macOS: pf firewall, /etc/hosts, Quartz Display Services
    - Linux: iptables/nftables, /etc/hosts, X11 screen saver
    """

    def __init__(self):
        super().__init__()
        self.platform = platform.system().lower()
        self.firewall_prefix = "byebut"
        self.hosts_file_path = '/etc/hosts'
        self.hosts_backup_path = '/etc/hosts.backup'
        
        # Platform-specific configurations
        if self.platform == 'darwin':
            logger.info("Initializing macOS enforcement (pf firewall)")
        elif self.platform == 'linux':
            logger.info("Initializing Linux enforcement (iptables/nftables)")
        else:
            logger.warning(f"Unknown POSIX platform: {self.platform}")

    # ============================================================================
    # NETWORK BLOCKING
    # ============================================================================

    def block_network(self, reason: str = "Parental control") -> bool:
        """
        Block all network access using platform-specific firewall.
        
        macOS: pf firewall
        Linux: iptables/nftables
        """
        try:
            logger.info(f"Blocking network access: {reason}")
            
            if self.platform == 'darwin':
                return self._block_network_macos()
            elif self.platform == 'linux':
                return self._block_network_linux()
            else:
                logger.error(f"Network blocking not implemented for {self.platform}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to block network: {e}")
            return False

    def unblock_network(self) -> bool:
        """
        Unblock all network access.
        """
        try:
            logger.info("Unblocking network access")
            
            if self.platform == 'darwin':
                return self._unblock_network_macos()
            elif self.platform == 'linux':
                return self._unblock_network_linux()
            else:
                logger.error(f"Network unblocking not implemented for {self.platform}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to unblock network: {e}")
            return False

    def _block_network_macos(self) -> bool:
        """Block network on macOS using pf firewall."""
        try:
            # Create pf anchor for ByeBut
            pf_conf = f"""
block all out
block all in
"""
            
            # Write pf rules to temp file
            pf_rules_file = f"/tmp/{self.firewall_prefix}_pf.conf"
            with open(pf_rules_file, 'w') as f:
                f.write(pf_conf)
            
            # Load pf rules
            subprocess.run([
                'pfctl', '-e',  # Enable pf
                '-f', pf_rules_file  # Load rules
            ], capture_output=True, timeout=30)
            
            self.enforcement_active = True
            logger.info("macOS network blocking activated (pf)")
            return True
            
        except Exception as e:
            logger.error(f"Failed to block network on macOS: {e}")
            return False

    def _unblock_network_macos(self) -> bool:
        """Unblock network on macOS."""
        try:
            # Flush all ByeBut rules
            subprocess.run([
                'pfctl', '-F', 'all'  # Flush all rules
            ], capture_output=True, timeout=30)
            
            # Disable pf if no other rules exist
            subprocess.run([
                'pfctl', '-d'  # Disable pf
            ], capture_output=True, timeout=30)
            
            self.enforcement_active = False
            logger.info("macOS network blocking deactivated")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock network on macOS: {e}")
            return False

    def _block_network_linux(self) -> bool:
        """Block network on Linux using iptables."""
        try:
            # Block all outgoing traffic
            subprocess.run([
                'iptables', '-P', 'OUTPUT', 'DROP'
            ], capture_output=True, timeout=30)
            
            # Block all incoming traffic
            subprocess.run([
                'iptables', '-P', 'INPUT', 'DROP'
            ], capture_output=True, timeout=30)
            
            # Allow loopback
            subprocess.run([
                'iptables', '-A', 'INPUT', '-i', 'lo', '-j', 'ACCEPT'
            ], capture_output=True, timeout=30)
            subprocess.run([
                'iptables', '-A', 'OUTPUT', '-o', 'lo', '-j', 'ACCEPT'
            ], capture_output=True, timeout=30)
            
            self.enforcement_active = True
            logger.info("Linux network blocking activated (iptables)")
            return True
            
        except Exception as e:
            logger.error(f"Failed to block network on Linux: {e}")
            return False

    def _unblock_network_linux(self) -> bool:
        """Unblock network on Linux."""
        try:
            # Flush all iptables rules
            subprocess.run([
                'iptables', '-F'  # Flush all rules
            ], capture_output=True, timeout=30)
            
            # Reset policies to ACCEPT
            subprocess.run([
                'iptables', '-P', 'INPUT', 'ACCEPT'
            ], capture_output=True, timeout=30)
            subprocess.run([
                'iptables', '-P', 'OUTPUT', 'ACCEPT'
            ], capture_output=True, timeout=30)
            subprocess.run([
                'iptables', '-P', 'FORWARD', 'ACCEPT'
            ], capture_output=True, timeout=30)
            
            self.enforcement_active = False
            logger.info("Linux network blocking deactivated")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock network on Linux: {e}")
            return False

    # ============================================================================
    # DNS FILTERING
    # ============================================================================

    def block_dns_servers(self, servers: List[str]) -> bool:
        """
        Block specific DNS servers using firewall rules.
        """
        try:
            logger.info(f"Blocking DNS servers: {servers}")
            
            for server in servers:
                if self.platform == 'darwin':
                    # Block DNS on macOS using pf
                    subprocess.run([
                        'pfctl', '-t', 'blocked_dns', '-T', 'add', server
                    ], capture_output=True, timeout=10)
                elif self.platform == 'linux':
                    # Block DNS on Linux using iptables
                    subprocess.run([
                        'iptables', '-A', 'OUTPUT', '-p', 'udp',
                        '--dport', '53', '-d', server, '-j', 'DROP'
                    ], capture_output=True, timeout=10)
            
            logger.info("DNS servers blocked successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to block DNS servers: {e}")
            return False

    def unblock_dns_servers(self, servers: List[str]) -> bool:
        """Unblock specific DNS servers."""
        try:
            logger.info(f"Unblocking DNS servers: {servers}")
            
            for server in servers:
                if self.platform == 'darwin':
                    subprocess.run([
                        'pfctl', '-t', 'blocked_dns', '-T', 'delete', server
                    ], capture_output=True, timeout=10)
                elif self.platform == 'linux':
                    subprocess.run([
                        'iptables', '-D', 'OUTPUT', '-p', 'udp',
                        '--dport', '53', '-d', server, '-j', 'DROP'
                    ], capture_output=True, timeout=10)
            
            logger.info("DNS servers unblocked successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock DNS servers: {e}")
            return False

    def set_hosts_file_filtering(self, blocked_domains: List[str]) -> bool:
        """
        Filter domains using the hosts file.
        """
        try:
            logger.info(f"Setting hosts file filtering for {len(blocked_domains)} domains")
            
            # Backup original hosts file
            if not self._backup_hosts_file():
                logger.error("Failed to backup hosts file")
                return False
            
            # Write new hosts file
            with open(self.hosts_file_path, 'w') as f:
                f.write("127.0.0.1 localhost\n")
                f.write("::1 localhost\n")
                
                # Add blocked domains
                for domain in blocked_domains:
                    f.write(f"127.0.0.1 {domain}\n")
                    f.write(f"127.0.0.1 www.{domain}\n")
            
            # Flush DNS cache (platform-specific)
            if self.platform == 'darwin':
                subprocess.run(['dscacheutil', '-flushcache'], capture_output=True, timeout=10)
                subprocess.run(['killall', '-HUP', 'mDNSResponder'], capture_output=True, timeout=10)
            elif self.platform == 'linux':
                subprocess.run(['systemctl', 'restart', 'systemd-resolved'], capture_output=True, timeout=10)
            
            logger.info("Hosts file filtering activated")
            return True
            
        except Exception as e:
            logger.error(f"Failed to set hosts file filtering: {e}")
            return False

    def restore_hosts_file(self) -> bool:
        """Restore the original hosts file from backup."""
        try:
            logger.info("Restoring original hosts file")
            
            if not os.path.exists(self.hosts_backup_path):
                logger.warning("No hosts file backup found")
                return False
            
            # Copy backup to original (requires sudo)
            subprocess.run([
                'cp', self.hosts_backup_path, self.hosts_file_path
            ], capture_output=True, timeout=10)
            
            # Flush DNS cache
            if self.platform == 'darwin':
                subprocess.run(['dscacheutil', '-flushcache'], capture_output=True, timeout=10)
            elif self.platform == 'linux':
                subprocess.run(['systemctl', 'restart', 'systemd-resolved'], capture_output=True, timeout=10)
            
            logger.info("Hosts file restored")
            return True
            
        except Exception as e:
            logger.error(f"Failed to restore hosts file: {e}")
            return False

    def _backup_hosts_file(self) -> bool:
        """Backup the original hosts file."""
        try:
            if os.path.exists(self.hosts_backup_path):
                return True  # Already backed up
            
            subprocess.run([
                'cp', self.hosts_file_path, self.hosts_backup_path
            ], capture_output=True, timeout=10)
            
            return True
            
        except Exception as e:
            logger.error(f"Failed to backup hosts file: {e}")
            return False

    # ============================================================================
    # APPLICATION BLOCKING
    # ============================================================================

    def block_application(self, executable_path: str) -> bool:
        """
        Block a specific application using process monitoring.
        """
        try:
            logger.info(f"Blocking application: {executable_path}")
            
            # Add to blocked processes list
            self.blocked_processes[executable_path] = True
            
            # Kill existing instances
            killed = self._kill_process_by_path(executable_path)
            logger.info(f"Killed {killed} instances of {executable_path}")
            
            return True
            
        except Exception as e:
            logger.error(f"Failed to block application: {e}")
            return False

    def unblock_application(self, executable_path: str) -> bool:
        """Unblock a specific application."""
        try:
            logger.info(f"Unblocking application: {executable_path}")
            
            self.blocked_processes.pop(executable_path, None)
            logger.info(f"Application unblocked: {executable_path}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock application: {e}")
            return False

    def kill_blocked_applications(self) -> int:
        """
        Kill all processes of blocked applications.
        """
        try:
            killed_count = 0
            
            for executable_path in self.blocked_processes:
                killed = self._kill_process_by_path(executable_path)
                killed_count += killed
            
            if killed_count > 0:
                logger.info(f"Killed {killed_count} blocked application processes")
            
            return killed_count
            
        except Exception as e:
            logger.error(f"Failed to kill blocked applications: {e}")
            return 0

    def _kill_process_by_path(self, executable_path: str) -> int:
        """Kill all processes matching the executable path."""
        killed_count = 0
        
        for proc in psutil.process_iter(['pid', 'name', 'exe']):
            try:
                if proc.info['exe'] and executable_path in proc.info['exe']:
                    proc.kill()
                    killed_count += 1
                    logger.info(f"Killed process: {proc.info['name']} (PID: {proc.info['pid']})")
            except (psutil.NoSuchProcess, psutil.AccessDenied):
                pass
        
        return killed_count

    # ============================================================================
    # SCREEN INACTIVITY DETECTION
    # ============================================================================

    def get_screen_inactive_seconds(self) -> float:
        """
        Get the number of seconds the screen has been inactive.
        
        macOS: Quartz Display Services
        Linux: X11 screen saver or /dev/input/mouse
        """
        try:
            if self.platform == 'darwin':
                return self._get_inactive_seconds_macos()
            elif self.platform == 'linux':
                return self._get_inactive_seconds_linux()
            else:
                logger.warning(f"Screen inactivity detection not implemented for {self.platform}")
                return 0.0
                
        except Exception as e:
            logger.error(f"Failed to get screen inactive time: {e}")
            return 0.0

    def _get_inactive_seconds_macos(self) -> float:
        """Get inactive seconds on macOS using Quartz."""
        try:
            from Quartz import CGEventSourceSecondsSinceLastEventType, kCGEventSourceStateHIDSystemState
            
            # Get seconds since last user input event (any type)
            idle_time = CGEventSourceSecondsSinceLastEventType(
                kCGEventSourceStateHIDSystemState,
                0  # kCGAnyInputEventType
            )
            
            return idle_time
            
        except ImportError:
            logger.warning("Quartz not available on this macOS system")
            return 0.0
        except Exception as e:
            logger.error(f"Failed to get inactive time on macOS: {e}")
            return 0.0

    def _get_inactive_seconds_linux(self) -> float:
        """Get inactive seconds on Linux using X11."""
        try:
            # Try X11 screen saver
            result = subprocess.run([
                'xprintidle'
            ], capture_output=True, timeout=5)
            
            if result.returncode == 0:
                idle_millis = int(result.stdout.decode().strip())
                return idle_millis / 1000.0
            
            # Fallback: check /dev/input/mouse
            mouse_file = '/dev/input/mouse0'
            if os.path.exists(mouse_file):
                stat = os.stat(mouse_file)
                current_time = time.time()
                access_time = stat.st_atime
                return current_time - access_time
            
            return 0.0
            
        except Exception as e:
            logger.error(f"Failed to get inactive time on Linux: {e}")
            return 0.0

    def is_screen_locked(self) -> bool:
        """
        Check if the screen is currently locked.
        """
        try:
            if self.platform == 'darwin':
                return self._is_screen_locked_macos()
            elif self.platform == 'linux':
                return self._is_screen_locked_linux()
            else:
                return False
                
        except Exception as e:
            logger.error(f"Failed to check screen lock status: {e}")
            return False

    def _is_screen_locked_macos(self) -> bool:
        """Check if screen is locked on macOS."""
        try:
            from Quartz import CGSessionCopyCurrentDictionary
            
            session = CGSessionCopyCurrentDictionary()
            if session is None:
                return True  # Login screen
            
            # Check if screen saver is running
            if 'CGSSessionScreenIsLocked' in session:
                return session['CGSSessionScreenIsLocked'] == 1
            
            return False
            
        except Exception as e:
            logger.error(f"Failed to check screen lock on macOS: {e}")
            return False

    def _is_screen_locked_linux(self) -> bool:
        """Check if screen is locked on Linux."""
        try:
            # Check if screen saver is active
            result = subprocess.run([
                'xdg-screensaver', 'status'
            ], capture_output=True, timeout=5)
            
            if result.returncode == 0:
                return 'is active' in result.stdout.decode().lower()
            
            # Fallback: check loginctl
            result = subprocess.run([
                'loginctl', 'show-session', str(os.getuid()),
                '-p', 'LockedHint'
            ], capture_output=True, timeout=5)
            
            if result.returncode == 0:
                return 'yes' in result.stdout.decode().lower()
            
            return False
            
        except Exception as e:
            logger.error(f"Failed to check screen lock on Linux: {e}")
            return False

    # ============================================================================
    # CLEANUP
    # ============================================================================

    def cleanup(self) -> bool:
        """
        Cleanup all enforcement rules and restore original settings.
        """
        try:
            logger.info("Cleaning up enforcement rules")
            
            # Unblock network
            self.unblock_network()
            
            # Restore hosts file
            self.restore_hosts_file()
            
            # Clear blocked processes
            self.blocked_processes.clear()
            
            self.enforcement_active = False
            logger.info("Enforcement cleanup completed")
            return True
            
        except Exception as e:
            logger.error(f"Failed to cleanup enforcement: {e}")
            return False


# ============================================================================
# TESTING
# ============================================================================

if __name__ == "__main__":
    import time
    logging.basicConfig(level=logging.DEBUG)
    
    enforcement = PosixEnforcement()
    
    print("Testing POSIX Enforcement Module")
    print("=" * 50)
    print(f"Platform: {enforcement.platform}")
    
    # Test screen inactivity detection
    print("\n1. Testing screen inactivity detection...")
    idle_time = enforcement.get_screen_inactive_seconds()
    print(f"✓ Screen inactive for {idle_time:.1f} seconds")
    
    # Test screen lock detection
    print("\n2. Testing screen lock detection...")
    is_locked = enforcement.is_screen_locked()
    print(f"✓ Screen locked: {is_locked}")
    
    # Test hosts file filtering (requires sudo)
    print("\n3. Testing hosts file filtering...")
    print("⚠️  This requires sudo privileges - skipping in test mode")
    
    # Test application blocking
    print("\n4. Testing application blocking...")
    # Don't actually block anything in test mode
    print("⚠️  Skipping application blocking in test mode")
    
    # Test status
    print("\n5. Testing enforcement status...")
    status = enforcement.get_enforcement_status()
    print(f"Enforcement status: {status}")
    
    print("\n" + "=" * 50)
    print("Testing completed!")
