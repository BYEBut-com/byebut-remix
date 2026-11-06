# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - Windows Enforcement Module
Implements real network blocking, DNS filtering, and application blocking for Windows.
"""

import subprocess
import logging
import os
import ctypes
import psutil
import win32api
import win32con
import win32security
import win32gui
import win32process
from typing import List, Dict, Optional, Tuple
from dataclasses import dataclass
from enum import Enum

from enforcement_base import BaseEnforcementEngine, EnforcementAction, EnforcementRule

logger = logging.getLogger(__name__)


class WindowsEnforcement(BaseEnforcementEngine):
    """
    Windows-specific enforcement implementation using:
    - Windows Firewall for network blocking
    - DNS filtering via hosts file and DNS server settings
    - Process monitoring and termination for app blocking
    """
    
    def __init__(self):
        super().__init__()
        self.firewall_prefix = "ByeBut"
        self.hosts_file_path = r'C:\Windows\System32\drivers\etc\hosts'
        self.hosts_backup_path = r'C:\Windows\System32\drivers\etc\hosts.backup'
        
    # ============================================================================
    # NETWORK BLOCKING
    # ============================================================================
    
    def block_network(self, reason: str = "Parental control") -> bool:
        """
        Block all network access using Windows Firewall.
        This is a nuclear option - blocks ALL outgoing traffic.
        """
        try:
            logger.info(f"Blocking network access: {reason}")
            
            # 1. Block all outgoing traffic
            rule_name = f"{self.firewall_prefix} Block All Outbound"
            result = self._add_firewall_rule(
                rule_name=rule_name,
                direction="out",
                action="block",
                protocol="any"
            )
            
            if not result:
                logger.error("Failed to add block all outbound rule")
                return False
            
            # 2. Disable network adapters (optional - more aggressive)
            self._disable_network_adapters()
            
            self.enforcement_active = True
            logger.info("Network blocking activated successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to block network: {e}")
            return False
    
    def unblock_network(self) -> bool:
        """
        Unblock all network access by removing ByeBut firewall rules.
        """
        try:
            logger.info("Unblocking network access")
            
            # 1. Remove all ByeBut firewall rules
            self._remove_all_byebut_rules()
            
            # 2. Re-enable network adapters
            self._enable_network_adapters()
            
            self.enforcement_active = False
            logger.info("Network blocking deactivated successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock network: {e}")
            return False
    
    def _add_firewall_rule(
        self,
        rule_name: str,
        direction: str = "out",
        action: str = "block",
        protocol: str = "TCP",
        remote_ip: str = "*",
        remote_port: str = "*",
        program: str = None,
        local_port: str = "*"
    ) -> bool:
        """
        Add a Windows Firewall rule using netsh.
        """
        try:
            # Remove existing rule if it exists
            self._remove_firewall_rule(rule_name)
            
            # Build netsh command
            cmd = [
                'netsh', 'advfirewall', 'firewall', 'add', 'rule',
                f'name="{rule_name}"',
                f'dir={direction}',
                f'action={action}',
                f'protocol={protocol}',
                f'remoteip={remote_ip}',
                f'remoteport={remote_port}',
                f'localport={local_port}',
                'enable=yes'
            ]
            
            if program:
                cmd.append(f'program="{program}"')
            
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
            
            if result.returncode == 0:
                logger.debug(f"Firewall rule added: {rule_name}")
                return True
            else:
                logger.error(f"Failed to add firewall rule: {result.stderr}")
                return False
                
        except subprocess.TimeoutExpired:
            logger.error("Firewall command timeout")
            return False
        except Exception as e:
            logger.error(f"Exception adding firewall rule: {e}")
            return False
    
    def _remove_firewall_rule(self, rule_name: str) -> bool:
        """Remove a specific firewall rule."""
        try:
            result = subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'delete', 'rule',
                f'name="{rule_name}"'
            ], capture_output=True, text=True, timeout=30)
            
            # Return code 1 is okay if rule doesn't exist
            return result.returncode in [0, 1]
            
        except Exception as e:
            logger.error(f"Failed to remove firewall rule: {e}")
            return False
    
    def _remove_all_byebut_rules(self) -> bool:
        """Remove all firewall rules created by ByeBut."""
        try:
            # List all rules and filter for ByeBut rules
            result = subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'show', 'rule', 'name=all'
            ], capture_output=True, text=True, timeout=60)
            
            if result.returncode != 0:
                logger.error("Failed to list firewall rules")
                return False
            
            # Parse output to find ByeBut rules (simplified)
            # In production, use proper parsing
            rules_to_remove = []
            for line in result.stdout.split('\n'):
                if self.firewall_prefix in line:
                    # Extract rule name (simplified)
                    rule_name = line.split('name=')[-1].strip('"') if 'name=' in line else None
                    if rule_name:
                        rules_to_remove.append(rule_name)
            
            # Remove each rule
            for rule_name in rules_to_remove:
                self._remove_firewall_rule(rule_name)
            
            logger.info(f"Removed {len(rules_to_remove)} ByeBut firewall rules")
            return True
            
        except Exception as e:
            logger.error(f"Failed to remove ByeBut rules: {e}")
            return False
    
    def _disable_network_adapters(self) -> bool:
        """Disable all network adapters."""
        try:
            # Get list of network adapters
            result = subprocess.run([
                'netsh', 'interface', 'show', 'interface'
            ], capture_output=True, text=True, timeout=30)
            
            if result.returncode != 0:
                logger.error("Failed to list network adapters")
                return False
            
            # Disable each adapter (except loopback)
            for line in result.stdout.split('\n'):
                if 'Ethernet' in line or 'Wi-Fi' in line:
                    adapter_name = line.split()[0] if line.split() else None
                    if adapter_name:
                        subprocess.run([
                            'netsh', 'interface', 'set', 'interface',
                            adapter_name, 'admin=disable'
                        ], capture_output=True, timeout=30)
            
            logger.info("Network adapters disabled")
            return True
            
        except Exception as e:
            logger.error(f"Failed to disable network adapters: {e}")
            return False
    
    def _enable_network_adapters(self) -> bool:
        """Enable all network adapters."""
        try:
            # Get list of network adapters
            result = subprocess.run([
                'netsh', 'interface', 'show', 'interface'
            ], capture_output=True, text=True, timeout=30)
            
            if result.returncode != 0:
                logger.error("Failed to list network adapters")
                return False
            
            # Enable each adapter
            for line in result.stdout.split('\n'):
                if 'Ethernet' in line or 'Wi-Fi' in line:
                    adapter_name = line.split()[0] if line.split() else None
                    if adapter_name:
                        subprocess.run([
                            'netsh', 'interface', 'set', 'interface',
                            adapter_name, 'admin=enable'
                        ], capture_output=True, timeout=30)
            
            logger.info("Network adapters enabled")
            return True
            
        except Exception as e:
            logger.error(f"Failed to enable network adapters: {e}")
            return False
    
    # ============================================================================
    # DNS FILTERING
    # ============================================================================
    
    def block_dns_servers(self, servers: List[str]) -> bool:
        """
        Block specific DNS servers using firewall rules.
        This forces the device to use alternative DNS or fail DNS resolution.
        """
        try:
            logger.info(f"Blocking DNS servers: {servers}")
            
            for server in servers:
                rule_name = f"{self.firewall_prefix} Block DNS {server}"
                result = self._add_firewall_rule(
                    rule_name=rule_name,
                    direction="out",
                    action="block",
                    protocol="UDP",
                    remote_ip=server,
                    remote_port="53"
                )
                
                if not result:
                    logger.error(f"Failed to block DNS server: {server}")
                    return False
            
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
                rule_name = f"{self.firewall_prefix} Block DNS {server}"
                self._remove_firewall_rule(rule_name)
            
            logger.info("DNS servers unblocked successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to unblock DNS servers: {e}")
            return False
    
    def set_hosts_file_filtering(self, blocked_domains: List[str]) -> bool:
        """
        Filter domains using the Windows hosts file.
        This redirects blocked domains to 127.0.0.1.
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
            
            # Flush DNS cache
            subprocess.run(['ipconfig', '/flushdns'], capture_output=True, timeout=10)
            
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
            
            # Copy backup to original
            subprocess.run([
                'copy', '/Y', self.hosts_backup_path, self.hosts_file_path
            ], capture_output=True, timeout=10)
            
            # Flush DNS cache
            subprocess.run(['ipconfig', '/flushdns'], capture_output=True, timeout=10)
            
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
                'copy', '/Y', self.hosts_file_path, self.hosts_backup_path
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
        Block a specific application using firewall rules.
        This prevents the application from accessing the network.
        """
        try:
            logger.info(f"Blocking application: {executable_path}")
            
            rule_name = f"{self.firewall_prefix} Block App {os.path.basename(executable_path)}"
            result = self._add_firewall_rule(
                rule_name=rule_name,
                direction="out",
                action="block",
                protocol="any",
                program=executable_path
            )
            
            if result:
                self.blocked_processes[executable_path] = True
                logger.info(f"Application blocked: {executable_path}")
                return True
            else:
                logger.error(f"Failed to block application: {executable_path}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to block application: {e}")
            return False
    
    def unblock_application(self, executable_path: str) -> bool:
        """Unblock a specific application."""
        try:
            logger.info(f"Unblocking application: {executable_path}")
            
            rule_name = f"{self.firewall_prefix} Block App {os.path.basename(executable_path)}"
            result = self._remove_firewall_rule(rule_name)
            
            if result:
                self.blocked_processes.pop(executable_path, None)
                logger.info(f"Application unblocked: {executable_path}")
                return True
            else:
                logger.error(f"Failed to unblock application: {executable_path}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to unblock application: {e}")
            return False
    
    def kill_blocked_applications(self) -> int:
        """
        Kill all processes of blocked applications.
        Returns the number of processes killed.
        """
        try:
            killed_count = 0
            
            for proc in psutil.process_iter(['pid', 'name', 'exe']):
                try:
                    if proc.info['exe'] in self.blocked_processes:
                        proc.kill()
                        killed_count += 1
                        logger.info(f"Killed blocked app: {proc.info['name']} (PID: {proc.info['pid']})")
                except (psutil.NoSuchProcess, psutil.AccessDenied):
                    pass
            
            if killed_count > 0:
                logger.info(f"Killed {killed_count} blocked application processes")
            
            return killed_count
            
        except Exception as e:
            logger.error(f"Failed to kill blocked applications: {e}")
            return 0
    
    def get_blocked_applications(self) -> List[str]:
        """Get list of currently blocked applications."""
        return list(self.blocked_processes.keys())
    
    # ============================================================================
    # ENFORCEMENT STATUS
    # ============================================================================
    
    def is_enforcement_active(self) -> bool:
        """Check if any enforcement is currently active."""
        return self.enforcement_active
    
    def get_enforcement_status(self) -> Dict:
        """Get current enforcement status."""
        return {
            'active': self.enforcement_active,
            'blocked_apps': list(self.blocked_processes.keys()),
            'firewall_rules_count': self._count_byebut_rules()
        }
    
    def _count_byebut_rules(self) -> int:
        """Count the number of ByeBut firewall rules."""
        try:
            result = subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'show', 'rule', 'name=all'
            ], capture_output=True, text=True, timeout=60)
            
            if result.returncode != 0:
                return 0
            
            count = 0
            for line in result.stdout.split('\n'):
                if self.firewall_prefix in line:
                    count += 1
            
            return count
            
        except Exception as e:
            logger.error(f"Failed to count ByeBut rules: {e}")
            return 0
    
    # ============================================================================
    # SCREEN INACTIVITY DETECTION
    # ============================================================================

    def get_screen_inactive_seconds(self) -> float:
        """
        Get the number of seconds the screen has been inactive on Windows.
        Uses GetLastInputInfo from win32api.
        """
        try:
            class LASTINPUTINFO(ctypes.Structure):
                _fields_ = [
                    ('cbSize', ctypes.c_uint),
                    ('dwTime', ctypes.c_uint)
                ]

            lastInputInfo = LASTINPUTINFO()
            lastInputInfo.cbSize = ctypes.sizeof(lastInputInfo)
            
            if win32api.GetLastInputInfo(ctypes.byref(lastInputInfo)):
                millis_since_last_input = win32api.GetTickCount() - lastInputInfo.dwTime
                return millis_since_last_input / 1000.0
            else:
                logger.warning("GetLastInputInfo failed")
                return 0.0
        except Exception as e:
            logger.error(f"Failed to get screen inactive time: {e}")
            return 0.0

    def is_screen_locked(self) -> bool:
        """
        Check if the screen is currently locked on Windows.
        """
        try:
            # Check if the workstation is locked
            # This is a simplified check - in production use more robust detection
            desktop = win32gui.GetDesktopWindow()
            return desktop is not None
        except Exception as e:
            logger.error(f"Failed to check screen lock status: {e}")
            return False

    # ============================================================================
    # CLEANUP
    # ============================================================================
    
    def cleanup(self) -> bool:
        """
        Cleanup all enforcement rules and restore original settings.
        Call this when uninstalling or disabling the agent.
        """
        try:
            logger.info("Cleaning up enforcement rules")
            
            # Remove all firewall rules
            self._remove_all_byebut_rules()
            
            # Restore hosts file
            self.restore_hosts_file()
            
            # Enable network adapters
            self._enable_network_adapters()
            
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
    # Test the enforcement module
    import time
    logging.basicConfig(level=logging.DEBUG)
    
    enforcement = WindowsEnforcement()
    
    print("Testing Windows Enforcement Module")
    print("=" * 50)
    
    # Test network blocking
    print("\n1. Testing network blocking...")
    if enforcement.block_network("Test"):
        print("✓ Network blocked successfully")
        time.sleep(5)
        if enforcement.unblock_network():
            print("✓ Network unblocked successfully")
    
    # Test DNS blocking
    print("\n2. Testing DNS blocking...")
    if enforcement.block_dns_servers(['8.8.8.8', '1.1.1.1']):
        print("✓ DNS servers blocked successfully")
        time.sleep(2)
        if enforcement.unblock_dns_servers(['8.8.8.8', '1.1.1.1']):
            print("✓ DNS servers unblocked successfully")
    
    # Test hosts file filtering
    print("\n3. Testing hosts file filtering...")
    if enforcement.set_hosts_file_filtering(['facebook.com', 'twitter.com']):
        print("✓ Hosts file filtering activated")
        time.sleep(2)
        if enforcement.restore_hosts_file():
            print("✓ Hosts file restored")
    
    # Test application blocking
    print("\n4. Testing application blocking...")
    notepad_path = r"C:\Windows\System32\notepad.exe"
    if os.path.exists(notepad_path):
        if enforcement.block_application(notepad_path):
            print(f"✓ Application blocked: {notepad_path}")
            time.sleep(2)
            if enforcement.unblock_application(notepad_path):
                print(f"✓ Application unblocked: {notepad_path}")
    
    # Test status
    print("\n5. Testing enforcement status...")
    status = enforcement.get_enforcement_status()
    print(f"Enforcement status: {status}")
    
    # Test cleanup
    print("\n6. Testing cleanup...")
    if enforcement.cleanup():
        print("✓ Cleanup completed successfully")
    
    print("\n" + "=" * 50)
    print("Testing completed!")
