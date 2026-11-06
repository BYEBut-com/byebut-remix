# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - Enforcement Base Module
Abstract base class for platform-specific enforcement implementations.
"""

import logging
from abc import ABC, abstractmethod
from typing import List, Dict, Optional
from dataclasses import dataclass
from enum import Enum

logger = logging.getLogger(__name__)


class EnforcementAction(Enum):
    """Types of enforcement actions"""
    BLOCK_NETWORK = "block_network"
    UNBLOCK_NETWORK = "unblock_network"
    BLOCK_DNS = "block_dns"
    UNBLOCK_DNS = "unblock_dns"
    BLOCK_APP = "block_app"
    UNBLOCK_APP = "unblock_app"
    KILL_PROCESS = "kill_process"


@dataclass
class EnforcementRule:
    """Represents an enforcement rule"""
    rule_name: str
    action: EnforcementAction
    target: str  # IP, domain, or executable path
    enabled: bool = True


class BaseEnforcementEngine(ABC):
    """
    Abstract base class for platform-specific enforcement engines.
    
    All platform implementations (Windows, macOS, Linux) must inherit from this
    and implement the abstract methods. This ensures a consistent interface
    across platforms while allowing platform-specific implementations.
    """

    def __init__(self):
        self.enforcement_active = False
        self.blocked_processes: Dict[str, bool] = {}

    # ============================================================================
    # NETWORK BLOCKING (Abstract)
    # ============================================================================

    @abstractmethod
    def block_network(self, reason: str = "Parental control") -> bool:
        """
        Block all network access.
        
        Platform-specific implementations may use:
        - Windows: Windows Firewall
        - macOS: pf firewall
        - Linux: iptables/nftables
        
        Args:
            reason: Human-readable reason for blocking
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def unblock_network(self) -> bool:
        """
        Unblock all network access.
        
        Returns:
            True if successful, False otherwise
        """
        pass

    # ============================================================================
    # DNS FILTERING (Abstract)
    # ============================================================================

    @abstractmethod
    def block_dns_servers(self, servers: List[str]) -> bool:
        """
        Block specific DNS servers.
        
        Args:
            servers: List of DNS server IP addresses to block
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def unblock_dns_servers(self, servers: List[str]) -> bool:
        """
        Unblock specific DNS servers.
        
        Args:
            servers: List of DNS server IP addresses to unblock
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def set_hosts_file_filtering(self, blocked_domains: List[str]) -> bool:
        """
        Filter domains using the hosts file.
        
        This redirects blocked domains to 127.0.0.1.
        
        Args:
            blocked_domains: List of domain names to block
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def restore_hosts_file(self) -> bool:
        """
        Restore the original hosts file from backup.
        
        Returns:
            True if successful, False otherwise
        """
        pass

    # ============================================================================
    # APPLICATION BLOCKING (Abstract)
    # ============================================================================

    @abstractmethod
    def block_application(self, executable_path: str) -> bool:
        """
        Block a specific application.
        
        Platform implementations may:
        - Prevent network access
        - Terminate running instances
        - Prevent launching new instances
        
        Args:
            executable_path: Path to the executable to block
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def unblock_application(self, executable_path: str) -> bool:
        """
        Unblock a specific application.
        
        Args:
            executable_path: Path to the executable to unblock
            
        Returns:
            True if successful, False otherwise
        """
        pass

    @abstractmethod
    def kill_blocked_applications(self) -> int:
        """
        Kill all processes of blocked applications.
        
        Returns:
            Number of processes killed
        """
        pass

    # ============================================================================
    # SCREEN INACTIVITY DETECTION (Abstract)
    # ============================================================================

    @abstractmethod
    def get_screen_inactive_seconds(self) -> float:
        """
        Get the number of seconds the screen has been inactive.
        
        Platform implementations:
        - Windows: GetLastInputInfo
        - macOS: CGEventSourceSecondsSinceLastEventType
        - Linux: X11 screen saver or /dev/input/mouse
        
        Returns:
            Seconds since last user input
        """
        pass

    @abstractmethod
    def is_screen_locked(self) -> bool:
        """
        Check if the screen is currently locked.
        
        Returns:
            True if screen is locked, False otherwise
        """
        pass

    # ============================================================================
    # COMMON IMPLEMENTATIONS (Not Abstract)
    # ============================================================================

    def get_blocked_applications(self) -> List[str]:
        """Get list of currently blocked applications."""
        return list(self.blocked_processes.keys())

    def is_enforcement_active(self) -> bool:
        """Check if any enforcement is currently active."""
        return self.enforcement_active

    def get_enforcement_status(self) -> Dict:
        """Get current enforcement status."""
        return {
            'active': self.enforcement_active,
            'blocked_apps': list(self.blocked_processes.keys()),
            'platform': self.__class__.__name__
        }

    # ============================================================================
    # CLEANUP (Abstract)
    # ============================================================================

    @abstractmethod
    def cleanup(self) -> bool:
        """
        Cleanup all enforcement rules and restore original settings.
        Call this when uninstalling or disabling the agent.
        
        Returns:
            True if successful, False otherwise
        """
        pass
