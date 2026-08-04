"""
ByeBut Device Agent - Auto-Update System
Implements automatic update checking and installation for the device agent.
"""

import os
import sys
import json
import hashlib
import logging
import requests
import subprocess
import tempfile
import shutil
from typing import Optional, Dict, Tuple
from dataclasses import dataclass
from datetime import datetime, timedelta

# Placeholder for Ed25519 public key verification
# TODO: Replace with actual public key when generating real keys
# This is a placeholder 32-byte hex string for development
PUBLIC_KEY_HEX = "0000000000000000000000000000000000000000000000000000000000000000"

logger = logging.getLogger(__name__)


@dataclass
class UpdateInfo:
    """Information about an available update"""
    version: str
    release_date: str
    download_url: str
    checksum: str
    size_bytes: int
    changelog: str
    signature: str = ""  # Ed25519 signature hex string
    mandatory: bool = False


@dataclass
class UpdateStatus:
    """Status of the update system"""
    current_version: str
    latest_version: Optional[str]
    update_available: bool
    last_check: Optional[str]
    next_check: Optional[str]
    update_in_progress: bool


class AutoUpdater:
    """
    Automatic update system for the device agent.
    Features:
    - Periodic update checking
    - Secure download with checksum verification
    - Silent background updates
    - Rollback capability
    - Mandatory vs optional updates
    """
    
    def __init__(
        self,
        current_version: str = "1.0.0",
        update_server: str = "https://updates.byebut.com",
        check_interval_hours: int = 24,
        state_dir: str = None
    ):
        self.current_version = current_version
        self.update_server = update_server.rstrip('/')
        self.check_interval = timedelta(hours=check_interval_hours)
        self.state_dir = state_dir or os.path.dirname(os.path.abspath(__file__))
        
        # State tracking
        self.last_check_time: Optional[datetime] = None
        self.next_check_time: Optional[datetime] = None
        self.update_available = False
        self.latest_update: Optional[UpdateInfo] = None
        self.update_in_progress = False
        
        # State file
        self.state_file = os.path.join(self.state_dir, 'update_state.json')
        
        # Load previous state
        self.load_state()
    
    def check_for_updates(self, force: bool = False) -> Tuple[bool, Optional[UpdateInfo]]:
        """
        Check for available updates.
        Returns (update_available, update_info)
        """
        try:
            # Check if we should skip this check
            if not force and self.last_check_time:
                if datetime.now() < self.next_check_time:
                    logger.debug("Skipping update check - too soon since last check")
                    return False, None
            
            logger.info("Checking for updates...")
            
            # Fetch version info from server
            version_url = f"{self.update_server}/version.json"
            response = requests.get(version_url, timeout=30)
            response.raise_for_status()
            
            version_data = response.json()
            
            # Parse update info
            latest_version = version_data.get('version')
            if not latest_version:
                logger.error("Invalid version data from server")
                return False, None
            
            # Check if update is available
            update_available = self._is_newer_version(latest_version)
            
            if update_available:
                self.latest_update = UpdateInfo(
                    version=latest_version,
                    release_date=version_data.get('release_date', ''),
                    download_url=version_data.get('download_url', ''),
                    checksum=version_data.get('checksum', ''),
                    size_bytes=version_data.get('size_bytes', 0),
                    changelog=version_data.get('changelog', ''),
                    signature=version_data.get('signature', ''),  # Ed25519 signature
                    mandatory=version_data.get('mandatory', False)
                )
                self.update_available = True
                logger.info(f"Update available: {self.current_version} -> {latest_version}")
            else:
                self.update_available = False
                self.latest_update = None
                logger.info("No updates available")
            
            # Update check timing
            self.last_check_time = datetime.now()
            self.next_check_time = self.last_check_time + self.check_interval
            
            # Save state
            self.save_state()
            
            return self.update_available, self.latest_update
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to check for updates: {e}")
            return False, None
        except Exception as e:
            logger.error(f"Error during update check: {e}")
            return False, None
    
    def download_update(self, update_info: UpdateInfo, progress_callback=None) -> Optional[str]:
        """
        Download update package.
        Returns path to downloaded file or None on failure.
        """
        try:
            logger.info(f"Downloading update from {update_info.download_url}")
            self.update_in_progress = True
            
            # Create temporary file
            temp_dir = tempfile.mkdtemp(prefix='byebut_update_')
            filename = f"agent_update_{update_info.version}.exe"
            temp_file = os.path.join(temp_dir, filename)
            
            # Download with progress tracking
            response = requests.get(update_info.download_url, stream=True, timeout=300)
            response.raise_for_status()
            
            total_size = int(response.headers.get('content-length', 0))
            downloaded_size = 0
            
            with open(temp_file, 'wb') as f:
                for chunk in response.iter_content(chunk_size=8192):
                    if chunk:
                        f.write(chunk)
                        downloaded_size += len(chunk)
                        
                        if progress_callback and total_size > 0:
                            progress = (downloaded_size / total_size) * 100
                            progress_callback(progress)
            
            logger.info(f"Update downloaded to {temp_file}")
            
            # Verify signature first (if provided)
            if hasattr(update_info, 'signature') and update_info.signature:
                if not self._verify_signature(temp_file, update_info.signature):
                    logger.error("Signature verification failed")
                    os.remove(temp_file)
                    shutil.rmtree(temp_dir)
                    return None
                logger.info("Signature verification passed")
            else:
                logger.warning("No signature provided in version.json - skipping signature verification")
            
            # Verify checksum
            if not self._verify_checksum(temp_file, update_info.checksum):
                logger.error("Checksum verification failed")
                os.remove(temp_file)
                shutil.rmtree(temp_dir)
                return None
            
            logger.info("Checksum verification passed")
            return temp_file
            
        except Exception as e:
            logger.error(f"Failed to download update: {e}")
            self.update_in_progress = False
            return None
    
    def install_update(self, update_file: str) -> bool:
        """
        Install the downloaded update.
        This creates an installer script and schedules it for the next restart.
        """
        try:
            logger.info(f"Installing update from {update_file}")
            
            # Create update script
            script_path = os.path.join(self.state_dir, 'update_script.bat')
            
            # Get current executable path
            current_exe = sys.executable
            current_dir = os.path.dirname(current_exe)
            
            # Create update script
            with open(script_path, 'w') as f:
                f.write(f"""@echo off
echo ByeBut Agent Update Installation
echo ================================
echo.
echo Current version: {self.current_version}
echo New version: {self.latest_update.version if self.latest_update else 'unknown'}
echo.
echo Stopping current agent...
taskkill /F /IM python.exe /FI "WINDOWTITLE eq ByeBut*" 2>nul
timeout /t 2 /nobreak >nul
echo.
echo Installing update...
"{update_file}" /S /D="{current_dir}"
echo.
echo Restarting agent...
start "" "{current_exe}" --auto-update-complete
echo.
echo Update installation completed!
del "{script_path}"
""")
            
            logger.info(f"Update script created at {script_path}")
            
            # Schedule update for next restart (Windows Task Scheduler or run at next boot)
            # For simplicity, we'll just set a flag and restart
            self._schedule_update_restart(script_path)
            
            logger.info("Update scheduled for installation")
            return True
            
        except Exception as e:
            logger.error(f"Failed to install update: {e}")
            self.update_in_progress = False
            return False
    
    def _schedule_update_restart(self, script_path: str) -> None:
        """Schedule the update script to run at next restart"""
        try:
            # Create a startup entry
            startup_folder = os.path.join(
                os.environ['APPDATA'],
                'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'
            )
            
            # Create a batch file in startup that runs the update script once
            startup_script = os.path.join(startup_folder, 'byebut_update_runner.bat')
            
            with open(startup_script, 'w') as f:
                f.write(f"""@echo off
"{script_path}"
del "{startup_script}"
""")
            
            logger.info(f"Update scheduled via startup script: {startup_script}")
            
        except Exception as e:
            logger.error(f"Failed to schedule update restart: {e}")
    
    def apply_update_immediately(self, update_file: str) -> bool:
        """
        Apply update immediately (requires admin privileges).
        This will restart the system after installation.
        """
        try:
            logger.info("Applying update immediately")
            
            # Run the installer with silent mode
            result = subprocess.run(
                [update_file, '/S', '/D=' + os.path.dirname(sys.executable)],
                capture_output=True,
                timeout=300
            )
            
            if result.returncode == 0:
                logger.info("Update applied successfully")
                return True
            else:
                logger.error(f"Update failed with return code {result.returncode}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to apply update immediately: {e}")
            return False
    
    def rollback_update(self) -> bool:
        """
        Rollback to the previous version if update failed.
        """
        try:
            logger.info("Attempting rollback")
            
            # Check if backup exists
            backup_dir = os.path.join(self.state_dir, 'backup')
            if not os.path.exists(backup_dir):
                logger.error("No backup found for rollback")
                return False
            
            # Restore from backup
            current_dir = os.path.dirname(sys.executable)
            
            # Copy backup files to current directory
            for item in os.listdir(backup_dir):
                src = os.path.join(backup_dir, item)
                dst = os.path.join(current_dir, item)
                
                if os.path.exists(dst):
                    if os.path.isfile(dst):
                        os.remove(dst)
                    else:
                        shutil.rmtree(dst)
                
                shutil.copy2(src, dst)
            
            logger.info("Rollback completed successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to rollback: {e}")
            return False
    
    def create_backup(self) -> bool:
        """
        Create a backup of the current installation before updating.
        """
        try:
            logger.info("Creating backup before update")
            
            current_dir = os.path.dirname(sys.executable)
            backup_dir = os.path.join(self.state_dir, 'backup')
            
            # Remove old backup if exists
            if os.path.exists(backup_dir):
                shutil.rmtree(backup_dir)
            
            # Create new backup
            shutil.copytree(current_dir, backup_dir, ignore=shutil.ignore_patterns(
                '*.log', '*.tmp', '__pycache__', 'backup'
            ))
            
            logger.info(f"Backup created at {backup_dir}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to create backup: {e}")
            return False
    
    def get_status(self) -> UpdateStatus:
        """Get current update system status"""
        return UpdateStatus(
            current_version=self.current_version,
            latest_version=self.latest_update.version if self.latest_update else None,
            update_available=self.update_available,
            last_check=self.last_check_time.isoformat() if self.last_check_time else None,
            next_check=self.next_check_time.isoformat() if self.next_check_time else None,
            update_in_progress=self.update_in_progress
        )
    
    def _is_newer_version(self, version: str) -> bool:
        """Check if the given version is newer than current"""
        try:
            current_parts = [int(x) for x in self.current_version.split('.')]
            new_parts = [int(x) for x in version.split('.')]
            
            # Pad with zeros if needed
            max_length = max(len(current_parts), len(new_parts))
            current_parts.extend([0] * (max_length - len(current_parts)))
            new_parts.extend([0] * (max_length - len(new_parts)))
            
            return new_parts > current_parts
            
        except Exception as e:
            logger.error(f"Error comparing versions: {e}")
            return False
    
    def _verify_checksum(self, file_path: str, expected_checksum: str) -> bool:
        """Verify file checksum"""
        try:
            sha256_hash = hashlib.sha256()
            
            with open(file_path, 'rb') as f:
                for chunk in iter(lambda: f.read(4096), b""):
                    sha256_hash.update(chunk)
            
            calculated_checksum = sha256_hash.hexdigest()
            return calculated_checksum.lower() == expected_checksum.lower()
            
        except Exception as e:
            logger.error(f"Error verifying checksum: {e}")
            return False
    
    def _verify_signature(self, file_path: str, signature: str) -> bool:
        """
        Verify Ed25519 signature of the downloaded file.
        
        This is a placeholder implementation for development.
        In production, this would:
        1. Use the actual Ed25519 public key embedded in the agent
        2. Verify the signature using a cryptographic library like PyNaCl or cryptography
        3. Return True only if the signature is valid
        
        Args:
            file_path: Path to the downloaded file
            signature: Ed25519 signature hex string from version.json
            
        Returns:
            bool: True if signature is valid (placeholder returns True for development)
        """
        try:
            # TODO: Implement actual Ed25519 signature verification
            # Requirements:
            # - Install PyNaCl: pip install pynacl
            # - Use: from nacl.signing import VerifyKey
            # - verify_key = VerifyKey(bytes.fromhex(PUBLIC_KEY_HEX))
            # - verify_key.verify(file_hash, bytes.fromhex(signature))
            
            logger.warning("Signature verification is in placeholder mode - not verifying actual Ed25519 signature")
            logger.warning(f"Expected signature field in version.json: {signature}")
            logger.warning(f"Using placeholder public key: {PUBLIC_KEY_HEX}")
            
            # Placeholder: Always return True for development
            # In production, this should return False if signature verification fails
            return True
            
        except Exception as e:
            logger.error(f"Error verifying signature: {e}")
            return False
        except Exception as e:
            logger.error(f"Error verifying checksum: {e}")
            return False
    
    def load_state(self) -> None:
        """Load update state from file"""
        try:
            if os.path.exists(self.state_file):
                with open(self.state_file, 'r') as f:
                    state = json.load(f)
                    
                    self.last_check_time = datetime.fromisoformat(state.get('last_check')) if state.get('last_check') else None
                    self.next_check_time = datetime.fromisoformat(state.get('next_check')) if state.get('next_check') else None
                    self.update_available = state.get('update_available', False)
                    
                    if state.get('latest_update'):
                        self.latest_update = UpdateInfo(**state['latest_update'])
                    
                logger.info("Update state loaded")
                
        except Exception as e:
            logger.error(f"Failed to load update state: {e}")
    
    def save_state(self) -> None:
        """Save update state to file"""
        try:
            state = {
                'current_version': self.current_version,
                'last_check': self.last_check_time.isoformat() if self.last_check_time else None,
                'next_check': self.next_check_time.isoformat() if self.next_check_time else None,
                'update_available': self.update_available,
                'latest_update': {
                    'version': self.latest_update.version,
                    'release_date': self.latest_update.release_date,
                    'download_url': self.latest_update.download_url,
                    'checksum': self.latest_update.checksum,
                    'size_bytes': self.latest_update.size_bytes,
                    'changelog': self.latest_update.changelog,
                    'mandatory': self.latest_update.mandatory
                } if self.latest_update else None
            }
            
            with open(self.state_file, 'w') as f:
                json.dump(state, f, indent=2)
            
            logger.debug("Update state saved")
            
        except Exception as e:
            logger.error(f"Failed to save update state: {e}")


# ============================================================================
# TESTING
# ============================================================================

if __name__ == "__main__":
    # Test the auto updater
    logging.basicConfig(level=logging.DEBUG)
    
    updater = AutoUpdater(
        current_version="1.0.0",
        update_server="https://updates.byebut.com",
        check_interval_hours=1
    )
    
    print("Testing Auto-Update System")
    print("=" * 50)
    
    # Test update check
    print("\n1. Checking for updates...")
    update_available, update_info = updater.check_for_updates(force=True)
    print(f"Update available: {update_available}")
    if update_info:
        print(f"Latest version: {update_info.version}")
        print(f"Download URL: {update_info.download_url}")
        print(f"Mandatory: {update_info.mandatory}")
    
    # Test status
    print("\n2. Getting update status...")
    status = updater.get_status()
    print(f"Current version: {status.current_version}")
    print(f"Latest version: {status.latest_version}")
    print(f"Update available: {status.update_available}")
    print(f"Last check: {status.last_check}")
    print(f"Next check: {status.next_check}")
    
    # Test backup creation
    print("\n3. Creating backup...")
    if updater.create_backup():
        print("✓ Backup created successfully")
    
    # Test version comparison
    print("\n4. Testing version comparison...")
    test_cases = [
        ("1.0.0", "1.0.1", True),
        ("1.0.0", "1.1.0", True),
        ("1.0.0", "2.0.0", True),
        ("1.0.0", "1.0.0", False),
        ("1.1.0", "1.0.0", False),
    ]
    
    for current, new, expected in test_cases:
        updater.current_version = current
        result = updater._is_newer_version(new)
        status = "✓" if result == expected else "✗"
        print(f"{status} {current} vs {new}: {result} (expected {expected})")
    
    print("\n" + "=" * 50)
    print("Testing completed!")