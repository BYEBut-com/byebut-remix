# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

#!/usr/bin/env python3
"""
ByeBut Device Agent - MVP
Python-based device agent for child devices (Windows initially)

Features:
- Device registration with backend
- Periodic polling of enforcement rules
- Heartbeat reporting with unlock token mechanism
- Network blocking (Windows Firewall / iptables)
- Fail-closed auto-blocking on heartbeat failure

Usage:
    python main.py --device-name "iPad de Juan" --platform windows --backend-url http://localhost:3102
"""

import argparse
import hashlib
import json
import os
import platform as sys_platform
import subprocess
import sys
import time
import uuid
from typing import List, Optional, Dict, Any
import requests
import logging
from pathlib import Path

# Configure logging FIRST (before any imports that might fail)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Storage manager (local/cloud/hybrid modes)
from storage_manager import StorageManager

# State gap detector (Layer 1 - Brain of 5-layer architecture)
from state_gap_detector import StateGapDetector, StateSnapshot

# Ed25519 signing (PyNaCl already in requirements.txt)
try:
    from nacl.signing import SigningKey
    from nacl.encoding import HexEncoder
    ED25519_AVAILABLE = True
except ImportError:
    ED25519_AVAILABLE = False
    logger.error("PyNaCl not available - Ed25519 signing will fail")

# Platform-specific enforcement modules
try:
    from windows_enforcement import WindowsEnforcement
    WINDOWS_ENFORCEMENT_AVAILABLE = True
except ImportError:
    WINDOWS_ENFORCEMENT_AVAILABLE = False
    logger.warning("Windows enforcement module not available")

# Screen time tracking module
try:
    from screen_time_tracker import WindowsScreenTimeTracker
    SCREEN_TIME_TRACKER_AVAILABLE = True
except ImportError:
    SCREEN_TIME_TRACKER_AVAILABLE = False
    logger.warning("Screen time tracker module not available")

# Inactive rewards module (micro-rewards for device inactivity)
try:
    from inactive_rewards import InactiveRewardsTracker, AutoRewardMonitor
    INACTIVE_REWARDS_AVAILABLE = True
except ImportError:
    INACTIVE_REWARDS_AVAILABLE = False
    logger.warning("Inactive rewards module not available")

# Auto-update module
try:
    from auto_updater import AutoUpdater
    AUTO_UPDATER_AVAILABLE = True
except ImportError:
    AUTO_UPDATER_AVAILABLE = False
    logger.warning("Auto-updater module not available")

# Anti-tampering module
try:
    from anti_tampering import AntiTampering
    ANTI_TAMPERING_AVAILABLE = True
except ImportError:
    ANTI_TAMPERING_AVAILABLE = False
    logger.warning("Anti-tampering module not available")

# DPAPI encryption module for Windows
try:
    from dpapi_encryption import EncryptedStateFile
    DPAPI_ENCRYPTION_AVAILABLE = True
except ImportError:
    DPAPI_ENCRYPTION_AVAILABLE = False
    logger.warning("DPAPI encryption module not available")

# Tray icon and local UI module
try:
    from tray_icon import LocalUI
    TRAY_ICON_AVAILABLE = True
except ImportError:
    TRAY_ICON_AVAILABLE = False
    logger.warning("Tray icon module not available")


def _registry_backend_url() -> Optional[str]:
    """
    Backend URL written by the installer in the Windows registry
    (HKLM/HKCU\\Software\\ByeBut\\BackendUrl). Returns None on non-Windows
    or when the value is absent.
    """
    if sys_platform.system() != 'Windows':
        return None
    try:
        import winreg
    except ImportError:
        return None

    for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
        try:
            with winreg.OpenKey(root, r'Software\ByeBut') as key:
                value, _ = winreg.QueryValueEx(key, 'BackendUrl')
                if isinstance(value, str) and value.strip():
                    return value.strip().rstrip('/')
        except OSError:
            continue
    return None


def _default_backend_url() -> str:
    """Resolution order: env var > registry (installer) > localhost (dev)."""
    env_url = os.getenv('BYEBUT_BACKEND_URL')
    if env_url:
        return env_url
    registry_url = _registry_backend_url()
    if registry_url:
        return registry_url
    # :3102 es el puerto real del API en pm2 (:3102 quedó viejo).
    return 'http://localhost:3102'


def _agent_state_dir() -> str:
    """
    Directorio estable para agent_state.json.

    En el exe frozen de PyInstaller, __file__ apunta al temp _MEI* que cambia
    en cada ejecución — guardar ahí perdería device_token/device_id en cada
    arranque. En frozen usamos %LOCALAPPDATA%\\ByeBut (sobrevive reinstalls
    y reboots). En desarrollo se mantiene junto a main.py.
    """
    if getattr(sys, 'frozen', False):
        base = os.environ.get('LOCALAPPDATA') or os.path.expanduser('~')
        state_dir = os.path.join(base, 'ByeBut')
        try:
            os.makedirs(state_dir, exist_ok=True)
        except OSError:
            pass
        return state_dir
    return os.path.dirname(os.path.abspath(__file__))


def load_env_file(env_path: str = None) -> None:
    """Load environment variables from .env file if it exists"""
    if env_path is None:
        env_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.env')
    
    if not os.path.exists(env_path):
        logger.debug(f"No .env file found at {env_path}")
        return
    
    logger.info(f"Loading environment variables from {env_path}")
    
    try:
        with open(env_path, 'r') as f:
            for line in f:
                line = line.strip()
                # Skip comments and empty lines
                if not line or line.startswith('#'):
                    continue
                
                # Parse KEY=VALUE format
                if '=' in line:
                    key, value = line.split('=', 1)
                    key = key.strip()
                    value = value.strip()
                    
                    # Remove quotes if present
                    if value.startswith('"') and value.endswith('"'):
                        value = value[1:-1]
                    elif value.startswith("'") and value.endswith("'"):
                        value = value[1:-1]
                    
                    # Set environment variable
                    os.environ[key] = value
                    logger.debug(f"Set {key}={value}")
    
    except Exception as e:
        logger.warning(f"Failed to load .env file: {e}")


class DeviceAgent:
    """Main device agent class"""
    
    def __init__(self, device_name: str, platform: str, backend_url: str, parent_user_id: Optional[str] = None, parent_user_token: Optional[str] = None, enrollment_token: Optional[str] = None, storage_mode: str = 'cloud'):
        self.device_name = device_name
        self.platform = platform
        self.backend_url = backend_url.rstrip('/')
        self.parent_user_id = parent_user_id  # UUID del padre (requerido para registro)
        self.parent_user_token = parent_user_token
        self.enrollment_token = enrollment_token
        self.device_id: Optional[str] = None
        self.device_token: Optional[str] = None
        self.registration_code: Optional[str] = None
        self.is_linked = False
        self.current_enforcement_status = 'active'  # 'active' or 'paused'
        self.should_run = True
        
        # Storage mode: 'local', 'cloud', or 'hybrid'
        self.storage_mode = storage_mode
        self.storage_manager: Optional['StorageManager'] = None
        
        # Unlock token mechanism
        self.current_unlock_token: Optional[str] = None
        self.token_expires_at: Optional[float] = None
        
        # Version info for auto-update
        self.current_version = '1.0.0'
        self.latest_version: Optional[str] = None
        self.update_check_interval = 3600  # Check for updates every hour
        self.last_update_check = 0
        
        # Polling interval (seconds)
        self.polling_interval = 30
        self.heartbeat_interval = 15  # Reduced to 15 seconds for tighter security
        
        # Fail-closed mechanism
        self.failed_heartbeat_count = 0
        self.max_failed_heartbeats = 3  # Auto-block after max failed heartbeats
        self.is_network_blocked = False

        # Ed25519 key pair for signing heartbeats
        self.private_key_hex: Optional[str] = None
        self.public_key_hex: Optional[str] = None
        
        # State file for persistence (stable dir when frozen — see _agent_state_dir)
        self.state_file = os.path.join(_agent_state_dir(), 'agent_state.json')
        
        # Initialize encrypted state file handler (uses DPAPI on Windows)
        self.encrypted_state = None
        if DPAPI_ENCRYPTION_AVAILABLE:
            try:
                self.encrypted_state = EncryptedStateFile(self.state_file)
                logger.info("[DeviceAgent] Encrypted state file handler initialized")
            except Exception as e:
                logger.error(f"[DeviceAgent] Failed to initialize encrypted state: {e}")
        
        # Initialize platform-specific enforcement
        self.windows_enforcement = None
        if platform == 'windows' and WINDOWS_ENFORCEMENT_AVAILABLE:
            try:
                self.windows_enforcement = WindowsEnforcement()
                logger.info("Windows enforcement module initialized")
            except Exception as e:
                logger.error(f"Failed to initialize Windows enforcement: {e}")
        
        # Initialize screen time tracker
        self.screen_time_tracker = None
        if platform == 'windows' and SCREEN_TIME_TRACKER_AVAILABLE:
            try:
                self.screen_time_tracker = WindowsScreenTimeTracker()
                logger.info("Screen time tracker initialized")
            except Exception as e:
                logger.error(f"Failed to initialize screen time tracker: {e}")

        # Initialize inactive rewards tracker (micro-rewards for inactivity)
        self.inactive_rewards_tracker = None
        self.auto_reward_monitor = None
        if INACTIVE_REWARDS_AVAILABLE:
            try:
                # Will initialize after registration when we have user_id
                logger.info("Inactive rewards module available (will init after registration)")
            except Exception as e:
                logger.error(f"Failed to initialize inactive rewards: {e}")
        
        # Camera agent (Robot Twin FPV — detections only, opt-in via
        # BYEBUT_CAMERA_ENABLED=1 o --enable-camera). Detections salen por
        # POST /api/v1/device-agent/camera/detections; nunca frames crudos.
        self.camera_agent = None
        self.telemetry_uploader = None
        self.enable_camera = os.getenv('BYEBUT_CAMERA_ENABLED', '0').lower() in ('1', 'true', 'yes')

        # Personal system agent (self-optimization for user's desktop — opt-in via
        # BYEBUT_PERSONAL_OPTIMIZATION_ENABLED=1 o --enable-personal-optimization).
        # Monitors performance, cleans disk, tracks usage, estimates carbon footprint.
        self.personal_agent = None
        self.enable_personal_optimization = os.getenv('BYEBUT_PERSONAL_OPTIMIZATION_ENABLED', '0').lower() in ('1', 'true', 'yes')
        self.personal_only = os.getenv('BYEBUT_PERSONAL_ONLY', '0').lower() in ('1', 'true', 'yes')

        # Personal system widget (tray icon with dashboard control)
        self.personal_widget = None
        self._distiller = None

        # Initialize auto-updater
        self.auto_updater = None
        if AUTO_UPDATER_AVAILABLE:
            try:
                # Update manifest vive en el backend Express bajo el namespace
                # canónico del device-agent (no en /api/agent/* que es IDE interno).
                default_update_server = f"{self.backend_url}/api/v1/device-agent/version"
                update_server = os.getenv('BYEBUT_UPDATE_SERVER', default_update_server)
                self.auto_updater = AutoUpdater(
                    current_version=self.current_version,
                    update_server=update_server,
                    check_interval_hours=24
                )
                logger.info(f"Auto-updater initialized pointing to {update_server}")
            except Exception as e:
                logger.error(f"Failed to initialize auto-updater: {e}")
        
        # Initialize anti-tampering system
        self.anti_tampering = None
        if ANTI_TAMPERING_AVAILABLE:
            try:
                # Define critical files to monitor
                # NOTE: agent_state.json NO va acá — el propio agente lo
                # reescribe en cada save_state() y el watchdog lo reportaría
                # como "file_modified" (falso positivo de tampering).
                critical_files = [
                    __file__,  # Main agent file
                    os.path.join(os.path.dirname(__file__), 'windows_enforcement.py'),
                    os.path.join(os.path.dirname(__file__), 'screen_time_tracker.py'),
                ]
                
                self.anti_tampering = AntiTampering(
                    agent_pid=os.getpid(),
                    critical_files=critical_files,
                    backend_url=self.backend_url,
                    device_id=None,  # Will be set after registration
                    device_token=None  # Will be set after registration
                )
                logger.info("Anti-tampering system initialized")
            except Exception as e:
                logger.error(f"Failed to initialize anti-tampering: {e}")
        
        # Initialize local UI (tray icon and web server)
        self.local_ui = None
        self.enable_tray = True  # Default to enabled
        
        # Initialize state gap detector (Layer 1 - Brain of 5-layer architecture)
        self.state_gap_detector = StateGapDetector()
        
        # Load state from file if exists
        self.load_state()
    
    def load_state(self) -> None:
        """Load agent state from file (encrypted with DPAPI on Windows)"""
        try:
            # Use encrypted state handler if available
            if self.encrypted_state:
                state = self.encrypted_state.load()
            else:
                # Fallback to plain JSON (non-Windows or disabled encryption)
                if os.path.exists(self.state_file):
                    with open(self.state_file, 'r') as f:
                        state = json.load(f)
                else:
                    state = {}
            
            if state:
                self.device_id = state.get('device_id')
                self.device_token = state.get('device_token')
                self.registration_code = state.get('registration_code')
                self.is_linked = state.get('is_linked', False)
                self.current_enforcement_status = state.get('current_enforcement_status', 'active')
                self.current_unlock_token = state.get('current_unlock_token')
                self.token_expires_at = state.get('token_expires_at')
                self.is_network_blocked = state.get('is_network_blocked', False)
                self.private_key_hex = state.get('private_key_hex')
                self.public_key_hex = state.get('public_key_hex')
                logger.info(f"[DeviceAgent] Loaded state from {self.state_file}")
                
                # Initialize storage manager if device_id is available
                if self.device_id:
                    self._init_storage_manager()
                    
        except Exception as e:
            logger.warning(f"[DeviceAgent] Failed to load state: {e}")
    
    def _init_storage_manager(self) -> None:
        """Initialize StorageManager based on storage_mode"""
        try:
            if self.storage_mode and self.device_id:
                self.storage_manager = StorageManager(
                    mode=self.storage_mode,
                    device_id=self.device_id,
                    sync_interval_seconds=900,
                    sync_callback=self._sync_hybrid_telemetry,
                )
                logger.info(f"[DeviceAgent] StorageManager initialized (mode: {self.storage_mode})")
        except Exception as e:
            logger.error(f"[DeviceAgent] Failed to initialize StorageManager: {e}")

    def _sync_hybrid_telemetry(self, records: List[Dict[str, Any]]) -> bool:
        """Sync queued hybrid telemetry and keep it queued when the server rejects it."""
        if not self.device_token:
            return False

        try:
            response = requests.post(
                f"{self.backend_url}/api/v1/devices/heartbeat",
                json={
                    'status': 'online',
                    'metadata': {'telemetry_batch': records},
                },
                headers={'Authorization': f'Bearer {self.device_token}'},
                timeout=10,
            )
            response.raise_for_status()
            return True
        except requests.exceptions.RequestException as error:
            logger.warning(f"Hybrid telemetry sync failed: {error}")
            return False
    
    def save_state(self) -> None:
        """Save agent state to file (encrypted with DPAPI on Windows)"""
        state = {
            'device_id': self.device_id,
            'device_token': self.device_token,
            'registration_code': self.registration_code,
            'is_linked': self.is_linked,
            'current_enforcement_status': self.current_enforcement_status,
            'current_version': self.current_version,
            'current_unlock_token': self.current_unlock_token,
            'token_expires_at': self.token_expires_at,
            'is_network_blocked': self.is_network_blocked,
            'private_key_hex': self.private_key_hex,
            'public_key_hex': self.public_key_hex
        }
        try:
            # Use encrypted state handler if available
            if self.encrypted_state:
                self.encrypted_state.save(state)
            else:
                # Fallback to plain JSON (non-Windows or disabled encryption)
                logger.warning("[DeviceAgent] INSECURE: Saving state in plaintext (encryption unavailable)")
                with open(self.state_file, 'w') as f:
                    json.dump(state, f, indent=2)
        except Exception as e:
            logger.error(f"[DeviceAgent] Failed to save state: {e}")

    def generate_ed25519_keypair(self) -> bool:
        """Generate Ed25519 key pair for signing heartbeats. Fail-closed if PyNaCl unavailable."""
        if not ED25519_AVAILABLE:
            logger.error("[DeviceAgent] PyNaCl not available - cannot generate Ed25519 keys")
            return False

        try:
            signing_key = SigningKey.generate()
            verify_key = signing_key.verify_key

            self.private_key_hex = signing_key.encode(encoder=HexEncoder).decode('ascii')
            self.public_key_hex = verify_key.encode(encoder=HexEncoder).decode('ascii')

            logger.info("[DeviceAgent] Ed25519 key pair generated successfully")
            return True
        except Exception as e:
            logger.error(f"[DeviceAgent] Failed to generate Ed25519 keys: {e}")
            return False

    def register_device(self) -> bool:
        """Register device with backend - fail-closed if registration fails"""
        if self.device_id and self.device_token:
            # Check if we have keys - if not, regenerate and re-register
            if not self.private_key_hex or not self.public_key_hex:
                logger.warning("[DeviceAgent] Device registered but missing Ed25519 keys - regenerating")
                if not self.generate_ed25519_keypair():
                    logger.error("[DeviceAgent] Failed to regenerate keys - cannot continue")
                    return False
                # Clear old registration to force re-register with new public key
                logger.info("[DeviceAgent] Clearing old registration to re-register with public key")
                self.device_id = None
                self.device_token = None
                self.registration_code = None
                self.save_state()
            else:
                logger.info("Device already registered with Ed25519 keys")
                return True

        logger.info(f"Registering device: {self.device_name} ({self.platform})")

        # Generate Ed25519 key pair before registration
        if not self.private_key_hex or not self.public_key_hex:
            if not self.generate_ed25519_keypair():
                logger.error("[DeviceAgent] Failed to generate Ed25519 keys - registration aborted")
                return False

        url = f"{self.backend_url}/api/v1/devices/register"

        if self.enrollment_token:
            url = f"{self.backend_url}/api/v1/devices/enrollment/claim"
            if not self.device_id:
                self.device_id = f"{self.platform}-{uuid.uuid4().hex}"

            payload = {
                'enrollment_token': self.enrollment_token,
                'device_id': self.device_id,
                'device_name': self.device_name,
                'agent_version': self.current_version,
                'os_info': sys_platform.platform(),
                'metadata': {'public_key': self.public_key_hex},
            }

            try:
                response = requests.post(url, json=payload, timeout=10)
                response.raise_for_status()
                data = response.json()
                registered_device = data.get('device') or {}
                self.device_id = registered_device.get('device_id') or self.device_id
                self.device_token = data.get('device_token')
                if not self.device_token:
                    logger.error("Enrollment response missing device_token")
                    return False
                self.enrollment_token = None
                self.save_state()
                logger.info("Device claimed successfully through one-time enrollment")
                return True
            except requests.exceptions.RequestException as e:
                logger.error(f"Enrollment claim failed: {e}")
                return False

        # Fail-fast: a parent JWT is required when no one-time enrollment exists.
        if not self.parent_user_token:
            logger.error(
                "[DeviceAgent] an enrollment token or parent user JWT is required for registration.\n"
                "  Prefer --enrollment-token for the family installation flow."
            )
            return False

        if not self.device_id:
            self.device_id = f"{self.platform}-{uuid.uuid4().hex}"

        payload = {
            'device_id': self.device_id,
            'device_name': self.device_name,
            'device_type': 'tv' if self.platform == 'android' else 'laptop',
            'storage_mode': self.storage_mode,
            'agent_version': self.current_version,
            'os_info': sys_platform.platform(),
            'metadata': {'public_key': self.public_key_hex},
        }
        headers = {'Authorization': f'Bearer {self.parent_user_token}'}
        
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=10)
            response.raise_for_status()
            data = response.json()

            registered_device = data.get('device') or {}
            self.device_id = registered_device.get('device_id') or self.device_id
            if not self.device_id:
                logger.error("Registration response missing device_id")
                return False

            token_response = requests.post(
                f"{self.backend_url}/api/auth/device-token",
                json={'device_id': self.device_id},
                headers=headers,
                timeout=10,
            )
            token_response.raise_for_status()
            self.device_token = token_response.json().get('device_token')
            if not self.device_token:
                logger.error("Device token response missing device_token")
                return False
            
            # Update anti-tampering system with device credentials
            if self.anti_tampering:
                self.anti_tampering.device_id = self.device_id
                self.anti_tampering.device_token = self.device_token
                logger.info("[DeviceAgent] Anti-tampering system configured with device credentials")
            
            self.save_state()
            
            logger.info(f"Device registered successfully")
            return True
        except requests.exceptions.RequestException as e:
            logger.error(f"Registration failed: {e}")
            logger.error("Device cannot operate without successful registration. Exiting.")
            return False
    
    def claim_with_code(self, code: str):
        """
        Vincular el dispositivo usando el código manual de 6 dígitos que el
        padre ve en el dashboard (POST /api/v1/devices/enrollment/claim-by-code).

        Returns:
            tuple[bool, str]: (exito, mensaje para mostrar al usuario)
        """
        digits = ''.join(ch for ch in str(code or '') if ch.isdigit())
        if len(digits) != 6:
            return False, 'El código de vinculación debe tener 6 dígitos.'

        if self.is_linked and self.device_token:
            return True, 'Este dispositivo ya está vinculado.'

        # Ed25519 keys are mandatory for heartbeats — generate if missing
        if not self.private_key_hex or not self.public_key_hex:
            if not ED25519_AVAILABLE or not self.generate_ed25519_keypair():
                return False, 'No se pudieron generar las claves de firma del dispositivo.'

        if not self.device_id:
            self.device_id = f"{self.platform}-{uuid.uuid4().hex}"

        url = f"{self.backend_url}/api/v1/devices/enrollment/claim-by-code"
        payload = {
            'manual_code': digits,
            'device_id': self.device_id,
            'device_name': self.device_name,
            'agent_version': self.current_version,
            'os_info': sys_platform.platform(),
            'metadata': {'public_key': self.public_key_hex},
        }

        try:
            response = requests.post(url, json=payload, timeout=15)
        except requests.exceptions.RequestException as e:
            logger.error(f"[DeviceAgent] claim-by-code network error: {e}")
            return False, 'No se pudo contactar al servidor. Revisá la conexión a internet.'

        if response.status_code == 201:
            data = response.json()
            claimed_device = data.get('device') or {}
            self.device_id = claimed_device.get('device_id') or self.device_id
            self.device_token = data.get('device_token')
            if not self.device_token:
                logger.error("[DeviceAgent] claim-by-code response missing device_token")
                return False, 'El servidor no devolvió credenciales del dispositivo.'

            self.is_linked = True
            self.enrollment_token = None

            if self.anti_tampering:
                self.anti_tampering.device_id = self.device_id
                self.anti_tampering.device_token = self.device_token

            self._init_storage_manager()
            self.save_state()
            logger.info("[DeviceAgent] Device claimed via manual code")
            return True, '¡Dispositivo vinculado! El control parental ya está activo.'

        try:
            error_code = response.json().get('error', '')
        except ValueError:
            error_code = ''

        if response.status_code == 404 or error_code == 'CODE_NOT_FOUND':
            return False, 'Código incorrecto. Verificá los 6 dígitos con tu mamá.'
        if response.status_code == 410 or error_code == 'ENROLLMENT_EXPIRED':
            return False, 'El código expiró. Pedile a tu mamá que genere uno nuevo.'
        if response.status_code == 429:
            return False, 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.'
        if response.status_code == 409:
            return False, 'Este dispositivo ya fue registrado anteriormente.'
        if response.status_code == 400:
            return False, 'Datos inválidos. Volvé a intentar.'

        logger.error(f"[DeviceAgent] claim-by-code failed: HTTP {response.status_code}")
        return False, f'Error del servidor (HTTP {response.status_code}). Intentá más tarde.'

    def hash_token(self, token: str) -> str:
        """Hash token using SHA-256"""
        return hashlib.sha256(token.encode()).hexdigest()
    
    def send_heartbeat(self) -> bool:
        """Send heartbeat to backend with Ed25519 signature and unlock token mechanism"""
        if not self.device_id or not self.device_token:
            logger.warning("Cannot send heartbeat: device not registered")
            return False

        if not self.private_key_hex or not ED25519_AVAILABLE:
            logger.error("Cannot send heartbeat: Ed25519 keys not available")
            return False

        # Build telemetry JSON with sorted keys (lexicographic order)
        # NOTE: pending_commands will be populated from backend response after heartbeat
        telemetry_json = json.dumps({
            'agent_version': self.current_version,
            'pending_commands': [],  # Will be updated from response.json().get('pending_commands', [])
            'status': 'online'
        }, sort_keys=True, separators=(',', ':'))

        # Storage mode handling
        if self.storage_mode == 'local':
            # Local mode: save to SQLite, DO NOT send to server
            if self.storage_manager:
                # Collect real system metrics
                import psutil
                telemetry_data = {
                    'cpu_usage': psutil.cpu_percent(interval=0.1),  # CPU % usage
                    'memory_usage': psutil.virtual_memory().percent,  # RAM % usage
                    'disk_usage': psutil.disk_usage('/').percent,  # Disk % usage
                    'network_status': 'online',
                    'metadata': json.loads(telemetry_json)
                }
                success = self.storage_manager.save_telemetry(telemetry_data)
                if success:
                    logger.debug(f"[LOCAL MODE] Telemetry saved locally (CPU: {telemetry_data['cpu_usage']:.1f}%, RAM: {telemetry_data['memory_usage']:.1f}%)")
                return success
            else:
                logger.warning("[LOCAL MODE] StorageManager not initialized")
                return False
        
        # Cloud or hybrid mode: send to server (original behavior)
        url = f"{self.backend_url}/api/child-devices/{self.device_id}/heartbeat"
        headers = {
            'Authorization': f'Bearer {self.device_token}'
        }

        # Enrich payload with activity context for sentiment analysis
        # current_activity: what the device detects the user is doing
        # screen_content_summary: brief summary of what's on screen (max 100 chars)
        current_activity = 'idle'  # Default: detect from active_apps if available
        screen_content_summary = ''
        
        try:
            import psutil
            # Infer activity from active processes
            for proc in psutil.process_iter(['name']):
                proc_name = proc.info['name'].lower()
                if any(word in proc_name for word in ['chrome', 'firefox', 'safari', 'edge']):
                    current_activity = 'browsing'
                    screen_content_summary = 'Web browsing'
                    break
                elif any(word in proc_name for word in ['steam', 'fortnite', 'unity', 'unreal']):
                    current_activity = 'gaming'
                    screen_content_summary = 'Gaming'
                    break
                elif any(word in proc_name for word in ['vscode', 'pycharm', 'visual studio', 'sublime']):
                    current_activity = 'coding'
                    screen_content_summary = 'Programming/IDE'
                    break
                elif any(word in proc_name for word in ['word', 'excel', 'powerpoint', 'sheets', 'docs']):
                    current_activity = 'studying'
                    screen_content_summary = 'Schoolwork/Homework'
                    break
                elif any(word in proc_name for word in ['zoom', 'teams', 'meet', 'slack']):
                    current_activity = 'communicating'
                    screen_content_summary = 'Video call/Chat'
                    break
        except Exception as e:
            logger.debug(f"Could not infer activity: {e}")

        telemetry = {
            'agent_version': self.current_version,
            'current_activity': current_activity,
            'pending_commands': [],
            'screen_content_summary': screen_content_summary[:100],
            'status': 'online',
        }
        telemetry_json = json.dumps(telemetry, sort_keys=True, separators=(',', ':'))

        # Generate nonce (32 random bytes, hex encoded = 64 chars)
        nonce = os.urandom(32).hex()
        timestamp = int(time.time() * 1000)
        telemetry_hash = hashlib.sha256(telemetry_json.encode('utf-8')).hexdigest()
        canonical_message = f"{self.device_id}|{timestamp}|{nonce}|{telemetry_hash}"

        try:
            signing_key = SigningKey(bytes.fromhex(self.private_key_hex))
            signature = signing_key.sign(canonical_message.encode('utf-8'))
            signature_hex = signature.signature.hex()
        except Exception as e:
            logger.error(f"Failed to sign heartbeat: {e}")
            return False

        current_token_hash = ''
        if self.current_unlock_token:
            current_token_hash = self.hash_token(self.current_unlock_token)

        payload = {
            'device_id': self.device_id,
            'timestamp': timestamp,
            'nonce': nonce,
            'telemetry': telemetry,
            'signature': signature_hex,
            'current_token_hash': current_token_hash,
        }
        
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=10)
            response.raise_for_status()
            data = response.json()
            
            # Hybrid mode: también guardar en local
            if self.storage_mode == 'hybrid' and self.storage_manager:
                import psutil
                telemetry_data = {
                    'cpu_usage': psutil.cpu_percent(interval=0.1),
                    'memory_usage': psutil.virtual_memory().percent,
                    'disk_usage': psutil.disk_usage('/').percent,
                    'network_status': 'online',
                    'metadata': json.loads(telemetry_json)
                }
                self.storage_manager.save_telemetry(telemetry_data)
            
            # Extract pending commands from backend response
            pending_commands = data.get('pending_commands', [])
            if pending_commands:
                logger.info(f"Received {len(pending_commands)} pending commands from backend")
                for cmd in pending_commands:
                    self._execute_pending_command(cmd)
            
            # Check if device is locked
            if data.get('status') == 'locked':
                logger.warning(f"Device locked by backend: {data.get('reason')}")
                self.block_network(reason=data.get('reason', 'Backend lock'))
                self.failed_heartbeat_count = 0  # Reset count since we got a response
                return False
            
            # Device is allowed - update token
            new_token = data.get('token')
            if new_token:
                self.current_unlock_token = new_token
                self.token_expires_at = time.time() + 90  # Conservative 90s expiry
                logger.debug("Unlock token renewed successfully")
            
            # Reset failed heartbeat count on success
            self.failed_heartbeat_count = 0
            
            # If network was blocked but we got allowed response, unblock
            if self.is_network_blocked and self.current_enforcement_status == 'active':
                logger.info("Network was blocked, now unblocking after successful heartbeat")
                self.unblock_network()
            
            # Report successful heartbeat as positive behavior (occasional reward)
            # Only report occasionally to avoid spamming (every ~10 heartbeats = ~5 minutes)
            if hasattr(self, '_heartbeat_count'):
                self._heartbeat_count += 1
            else:
                self._heartbeat_count = 1
            
            if self._heartbeat_count % 10 == 0:
                self.report_gamification_event('positive_behavior', {
                    'reason': 'consistent_heartbeat',
                    'heartbeat_count': self._heartbeat_count
                })
            
            return True
            
        except requests.exceptions.RequestException as e:
            logger.warning(f"Heartbeat failed: {e}")
            self.failed_heartbeat_count += 1
            
            # Fail-closed: auto-block after max failed heartbeats
            if self.failed_heartbeat_count >= self.max_failed_heartbeats:
                logger.error(f"Max failed heartbeats reached ({self.max_failed_heartbeats}), auto-blocking network")
                self.block_network(reason="Fail-closed: Too many failed heartbeats")
            
            return False

    def _execute_pending_command(self, command: Dict[str, Any]) -> bool:
        """Execute one backend command and acknowledge the result."""
        command_id = command.get('id')
        command_type = command.get('command')
        params = command.get('params') or {}

        if not command_id or command_type not in {'pause', 'resume', 'set_curfew', 'unlock'}:
            logger.error("Ignoring invalid device command: %s", command)
            return False

        try:
            if command_type == 'pause':
                success = self.block_network(reason=params.get('reason', 'Parent pause command'))
                if success:
                    self.current_enforcement_status = 'paused'
            elif command_type == 'resume':
                success = self.unblock_network()
                if success:
                    self.current_enforcement_status = 'active'
            elif command_type == 'unlock':
                success = self.unblock_network()
                if success:
                    self.current_enforcement_status = 'active'
            else:
                success = self._apply_curfew_command(params)

            if success:
                self.save_state()
            self._acknowledge_command(command_id, success, None if success else 'Local enforcement failed')
            return success
        except Exception as error:
            logger.exception("Command execution failed: %s", command_id)
            self._acknowledge_command(command_id, False, str(error))
            return False

    def _apply_curfew_command(self, params: Dict[str, Any]) -> bool:
        """Apply the curfew payload through the same local rule evaluator."""
        start = params.get('start') or params.get('curfew_start')
        end = params.get('end') or params.get('curfew_end')
        if not isinstance(start, str) or not isinstance(end, str):
            logger.error("Curfew command requires start and end times")
            return False

        self.curfew_start = start
        self.curfew_end = end
        return True

    def _acknowledge_command(self, command_id: str, success: bool, error: Optional[str]) -> bool:
        """Send a signed acknowledgement so commands cannot remain falsely pending."""
        if not self.device_id or not self.device_token or not self.private_key_hex or not ED25519_AVAILABLE:
            return False

        timestamp = int(time.time() * 1000)
        nonce = os.urandom(32).hex()
        status = 'applied' if success else 'failed'
        error_hash = hashlib.sha256(error.encode()).hexdigest() if error else ''
        canonical = f"{self.device_id}|{timestamp}|{nonce}|{command_id}|{status}|{error_hash}"
        signing_key = SigningKey(bytes.fromhex(self.private_key_hex))
        signature = signing_key.sign(canonical.encode('utf-8')).signature.hex()
        payload = {
            'device_id': self.device_id,
            'timestamp': timestamp,
            'nonce': nonce,
            'status': status,
            'error': error,
            'applied_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'signature': signature,
        }

        try:
            response = requests.post(
                f"{self.backend_url}/api/child-devices/{self.device_id}/commands/{command_id}/ack",
                json=payload,
                headers={'Authorization': f'Bearer {self.device_token}'},
                timeout=10,
            )
            response.raise_for_status()
            return True
        except requests.exceptions.RequestException as request_error:
            logger.error("Failed to acknowledge command %s: %s", command_id, request_error)
            return False
    
    def fetch_enforcement_rules(self) -> Optional[Dict[str, Any]]:
        """Fetch enforcement rules from backend"""
        if not self.device_id or not self.device_token:
            logger.warning("Cannot fetch rules: device not registered")
            return None
        
        # device_id viaja en el device JWT — el server lo toma de ahí.
        url = f"{self.backend_url}/api/v1/device-agent/rules"
        headers = {
            'Authorization': f'Bearer {self.device_token}'
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=10)
            response.raise_for_status()
            data = response.json()
            logger.debug(f"Fetched enforcement rules: {data}")
            return data
        except requests.exceptions.RequestException as e:
            logger.warning(f"Failed to fetch enforcement rules: {e}")
            return None
    
    def block_network(self, reason: str = "Unknown") -> bool:
        """Block network access for the device using real enforcement"""
        logger.warning(f"Blocking network access. Reason: {reason}")
        self.is_network_blocked = True
        self.save_state()
        
        # Use real enforcement module if available
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.block_network(reason)
        elif self.platform == 'windows':
            # Fallback to old implementation if module not available
            return self._block_windows_network()
        elif self.platform == 'mac':
            return self._block_mac_network()
        elif self.platform == 'linux':
            return self._block_linux_network()
        else:
            logger.warning(f"Network blocking not implemented for platform: {self.platform}")
            return False
    
    def unblock_network(self) -> bool:
        """Restore network access for the device using real enforcement"""
        logger.info("Restoring network access")
        self.is_network_blocked = False
        self.save_state()
        
        # Use real enforcement module if available
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.unblock_network()
        elif self.platform == 'windows':
            # Fallback to old implementation if module not available
            return self._unblock_windows_network()
        elif self.platform == 'mac':
            return self._unblock_mac_network()
        elif self.platform == 'linux':
            return self._unblock_linux_network()
        else:
            logger.warning(f"Network unblocking not implemented for platform: {self.platform}")
            return False
    
    def _block_windows_network(self) -> bool:
        """Block network on Windows using Windows Firewall"""
        try:
            # Block all outbound traffic using Windows Firewall
            # This creates a temporary blocking rule
            rule_name = "ByeBut-Device-Agent-Block"
            
            # Remove existing rule if present
            subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'delete', 'rule',
                f'name={rule_name}'
            ], capture_output=True, timeout=10)
            
            # Add new blocking rule
            result = subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'add', 'rule',
                f'name={rule_name}',
                'direction=out',
                'action=block',
                'profile=any',
                'enable=yes'
            ], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("Windows Firewall blocking rule applied successfully")
                return True
            else:
                logger.error(f"Failed to apply Windows Firewall rule: {result.stderr.decode()}")
                return False
                
        except Exception as e:
            logger.error(f"Failed to block Windows network: {e}")
            return False
    
    def _unblock_windows_network(self) -> bool:
        """Unblock network on Windows by removing firewall rule"""
        try:
            rule_name = "ByeBut-Device-Agent-Block"
            
            result = subprocess.run([
                'netsh', 'advfirewall', 'firewall', 'delete', 'rule',
                f'name={rule_name}'
            ], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("Windows Firewall blocking rule removed successfully")
                return True
            else:
                logger.warning(f"Failed to remove Windows Firewall rule (may not exist): {result.stderr.decode()}")
                return True  # Consider success even if rule didn't exist
                
        except Exception as e:
            logger.error(f"Failed to unblock Windows network: {e}")
            return False
    
    def _block_mac_network(self) -> bool:
        """Block network on macOS using pfctl"""
        try:
            # Block all outbound traffic using pfctl
            # This requires root privileges
            logger.warning("macOS network blocking requires root privileges")
            
            # Create a simple pf rule to block all traffic
            pf_rule = "block all\n"
            
            # Write rule to temporary file
            with open('/tmp/byebut_block_pf.conf', 'w') as f:
                f.write(pf_rule)
            
            # Load the rule (requires sudo)
            result = subprocess.run([
                'sudo', 'pfctl', '-e', '-f', '/tmp/byebut_block_pf.conf'
            ], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("macOS pf blocking rule applied successfully")
                return True
            else:
                logger.error(f"Failed to apply macOS pf rule: {result.stderr.decode()}")
                logger.warning("Network blocking on macOS requires sudo privileges")
                return False
                
        except Exception as e:
            logger.error(f"Failed to block macOS network: {e}")
            return False
    
    def _unblock_mac_network(self) -> bool:
        """Unblock network on macOS by disabling pf"""
        try:
            # Disable pf
            result = subprocess.run(['sudo', 'pfctl', '-d'], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("macOS pf disabled successfully")
                return True
            else:
                logger.warning(f"Failed to disable macOS pf: {result.stderr.decode()}")
                return True  # Consider success even if pf wasn't enabled
                
        except Exception as e:
            logger.error(f"Failed to unblock macOS network: {e}")
            return False
    
    def _block_linux_network(self) -> bool:
        """Block network on Linux using iptables"""
        try:
            # Block all outbound traffic using iptables
            # This requires root privileges
            logger.warning("Linux network blocking requires root privileges")
            
            # Drop all outgoing packets
            result = subprocess.run([
                'sudo', 'iptables', '-P', 'OUTPUT', 'DROP'
            ], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("Linux iptables blocking rule applied successfully")
                return True
            else:
                logger.error(f"Failed to apply Linux iptables rule: {result.stderr.decode()}")
                logger.warning("Network blocking on Linux requires sudo privileges")
                return False
                
        except Exception as e:
            logger.error(f"Failed to block Linux network: {e}")
            return False
    
    def _unblock_linux_network(self) -> bool:
        """Unblock network on Linux by resetting iptables"""
        try:
            # Accept all outgoing packets
            result = subprocess.run([
                'sudo', 'iptables', '-P', 'OUTPUT', 'ACCEPT'
            ], capture_output=True, timeout=10)
            
            if result.returncode == 0:
                logger.info("Linux iptables reset successfully")
                return True
            else:
                logger.warning(f"Failed to reset Linux iptables: {result.stderr.decode()}")
                return True  # Consider success even if iptables wasn't changed
                
        except Exception as e:
            logger.error(f"Failed to unblock Linux network: {e}")
            return False
    
    def apply_dns_filtering(self, block_all: bool) -> bool:
        """Apply DNS filtering using real enforcement module"""
        if self.platform == 'windows' and self.windows_enforcement:
            if block_all:
                # Block common DNS servers to force DNS failures
                dns_servers = ['8.8.8.8', '1.1.1.1', '9.9.9.9', '208.67.222.222']
                return self.windows_enforcement.block_dns_servers(dns_servers)
            else:
                # Unblock DNS servers
                dns_servers = ['8.8.8.8', '1.1.1.1', '9.9.9.9', '208.67.222.222']
                return self.windows_enforcement.unblock_dns_servers(dns_servers)
        else:
            # Fallback to network blocking
            logger.warning("DNS filtering not available, using network blocking instead")
            if block_all:
                return self.block_network(reason="DNS filtering requested")
            else:
                return self.unblock_network()
    
    def block_application(self, executable_path: str) -> bool:
        """Block a specific application using real enforcement"""
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.block_application(executable_path)
        else:
            logger.warning(f"Application blocking not implemented for platform: {self.platform}")
            return False
    
    def unblock_application(self, executable_path: str) -> bool:
        """Unblock a specific application"""
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.unblock_application(executable_path)
        else:
            logger.warning(f"Application unblocking not implemented for platform: {self.platform}")
            return False
    
    def block_domains(self, domains: list) -> bool:
        """Block specific domains using hosts file filtering"""
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.set_hosts_file_filtering(domains)
        else:
            logger.warning(f"Domain blocking not implemented for platform: {self.platform}")
            return False
    
    def unblock_domains(self) -> bool:
        """Restore original hosts file (unblock all domains)"""
        if self.platform == 'windows' and self.windows_enforcement:
            return self.windows_enforcement.restore_hosts_file()
        else:
            logger.warning(f"Domain unblocking not implemented for platform: {self.platform}")
            return False
    
    def report_gamification_event(self, event_type: str, data: dict = None) -> bool:
        """Report gamification events to backend for XP/coins rewards
        
        Args:
            event_type: Type of event ('screen_time_respected', 'curfew_complied', 
                        'healthy_break_taken', 'content_filtered', 'positive_behavior')
            data: Optional additional data about the event
        
        Returns:
            bool: True if event was reported successfully, False otherwise
        """
        if not self.device_id or not self.device_token:
            logger.warning("Cannot report gamification event: device not registered")
            return False
        
        valid_event_types = [
            'screen_time_respected',
            'curfew_complied', 
            'healthy_break_taken',
            'content_filtered',
            'positive_behavior'
        ]
        
        if event_type not in valid_event_types:
            logger.warning(f"Invalid gamification event type: {event_type}")
            return False
        
        url = f"{self.backend_url}/api/gamification/events"
        headers = {
            'Authorization': f'Bearer {self.device_token}',
            'Content-Type': 'application/json'
        }
        
        payload = {
            'device_id': self.device_id,
            'event_type': event_type,
            'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'data': data or {}
        }
        
        try:
            response = requests.post(url, headers=headers, json=payload, timeout=10)
            response.raise_for_status()
            result = response.json()
            
            if result.get('success'):
                if result.get('reward_applied'):
                    logger.info(f"Gamification reward applied: {event_type} (+{result.get('xp_rewarded', 0)} XP, +{result.get('coins_rewarded', 0)} coins)")
                else:
                    logger.info(f"Gamification event received (cooldown active): {event_type}")
                return True
            else:
                logger.warning(f"Gamification event not processed: {result.get('message', 'Unknown reason')}")
                return False
                
        except requests.exceptions.RequestException as e:
            logger.warning(f"Failed to report gamification event: {e}")
            return False
    
    def check_and_apply_enforcement(self) -> None:
        """Check enforcement rules and apply if changed using real enforcement"""
        rules = self.fetch_enforcement_rules()
        
        if not rules:
            logger.warning("No enforcement rules received")
            return
        
        new_status = rules.get('enforcement_status', 'active')
        rules_data = rules.get('rules', {})
        block_all = rules_data.get('block_all', False)
        allowed_domains = rules_data.get('allowed_domains', [])
        blocked_domains = rules_data.get('blocked_domains', [])
        
        # Check if enforcement status changed
        if new_status != self.current_enforcement_status or block_all != (self.current_enforcement_status == 'paused'):
            logger.info(f"Enforcement status changed: {self.current_enforcement_status} -> {new_status}")
            self.current_enforcement_status = new_status
            
            # Apply network blocking
            if block_all:
                self.block_network(reason="Enforcement rules require blocking")
            else:
                self.unblock_network()
            
            self.save_state()
        
        # Apply domain filtering if rules changed
        if blocked_domains and self.platform == 'windows' and self.windows_enforcement:
            logger.info(f"Applying domain filtering for {len(blocked_domains)} domains")
            blocked_count = len(blocked_domains)
            self.block_domains(blocked_domains)
            
            # Report content filtering as gamification event
            if blocked_count > 0:
                self.report_gamification_event('content_filtered', {
                    'domains_blocked': blocked_count,
                    'reason': 'domain_filtering'
                })
        elif not blocked_domains and self.platform == 'windows' and self.windows_enforcement:
            logger.info("Removing domain filtering")
            self.unblock_domains()
        
        # Apply application blocking (if backend provides app rules)
        # This would be extended when backend supports app-specific rules
        if rules_data.get('blocked_apps'):
            self._apply_app_blocking(rules_data.get('blocked_apps', []))
        
        # Check for curfew compliance and report gamification event
        curfew_start = rules_data.get('curfew_start')
        curfew_end = rules_data.get('curfew_end')
        if curfew_start and curfew_end:
            current_hour = time.localtime().tm_hour
            # If we're in curfew time and device is properly blocked, report compliance
            curfew_start_hour = int(curfew_start.split(':')[0])
            curfew_end_hour = int(curfew_end.split(':')[0])
            
            # Check if current time is within curfew range
            in_curfew_period = self._is_time_in_curfew(current_hour, curfew_start_hour, curfew_end_hour)
            
            if in_curfew_period and new_status == 'paused':
                # Device is properly blocked during curfew - report compliance
                self.report_gamification_event('curfew_complied', {
                    'curfew_start': curfew_start,
                    'curfew_end': curfew_end,
                    'current_hour': current_hour
                })
    
    def _apply_app_blocking(self, blocked_apps: list) -> None:
        """Apply application blocking for specific executables"""
        if not blocked_apps:
            return
        
        logger.info(f"Applying application blocking for {len(blocked_apps)} apps")
        
        for app_path in blocked_apps:
            if os.path.exists(app_path):
                if self.block_application(app_path):
                    logger.info(f"Blocked application: {app_path}")
                else:
                    logger.error(f"Failed to block application: {app_path}")
            else:
                logger.warning(f"Application not found: {app_path}")
    
    def _is_time_in_curfew(self, current_hour: int, start_hour: int, end_hour: int) -> bool:
        """Check if current time is within curfew period
        
        Args:
            current_hour: Current hour (0-23)
            start_hour: Curfew start hour (0-23)
            end_hour: Curfew end hour (0-23)
        
        Returns:
            bool: True if current time is within curfew period
        """
        if start_hour < end_hour:
            # Simple case: curfew within same day (e.g., 22:00 - 07:00 doesn't apply here)
            return start_hour <= current_hour < end_hour
        else:
            # Overnight curfew (e.g., 22:00 - 07:00)
            return current_hour >= start_hour or current_hour < end_hour

    def check_for_updates(self) -> bool:
        """Check for agent updates from backend"""
        if not self.device_id or not self.device_token:
            return False
        
        current_time = time.time()
        if current_time - self.last_update_check < self.update_check_interval:
            return False
        
        self.last_update_check = current_time
        
        url = f"{self.backend_url}/api/v1/device-agent/version"
        headers = {
            'Authorization': f'Bearer {self.device_token}',
            'X-Device-ID': self.device_id,
            'X-Current-Version': self.current_version
        }
        
        try:
            response = requests.get(url, headers=headers, timeout=10)
            response.raise_for_status()
            data = response.json()
            
            self.latest_version = data.get('latest_version')
            update_url = data.get('update_url')
            update_required = data.get('update_required', False)
            
            if self.latest_version and self.latest_version != self.current_version:
                logger.info(f"Update available: {self.current_version} -> {self.latest_version}")
                
                if update_required:
                    logger.warning("Required update available. Agent will attempt auto-update.")
                    return self.perform_auto_update(update_url)
                else:
                    logger.info("Optional update available. Use --update flag to upgrade.")
                    return True
            
            return False
        except requests.exceptions.RequestException as e:
            logger.warning(f"Failed to check for updates: {e}")
            return False
    
    def perform_auto_update(self, update_url: Optional[str]) -> bool:
        """Perform automatic agent update"""
        if not update_url:
            logger.error("No update URL provided")
            return False
        
        logger.info(f"Starting auto-update from {update_url}")
        
        try:
            # Download update
            response = requests.get(update_url, timeout=30)
            response.raise_for_status()
            
            # Save to temporary file
            temp_file = os.path.join(
                os.path.dirname(os.path.abspath(__file__)),
                f'agent_update_{int(time.time())}.py'
            )
            
            with open(temp_file, 'wb') as f:
                f.write(response.content)
            
            logger.info(f"Update downloaded to {temp_file}")
            
            # In production, this would:
            # 1. Verify signature
            # 2. Backup current version
            # 3. Replace files
            # 4. Restart agent
            
            logger.info("Auto-update downloaded. Manual restart required to apply update.")
            logger.info(f"New version: {self.latest_version}")
            logger.info(f"Update file: {temp_file}")
            
            # Update version in state
            self.current_version = self.latest_version or self.current_version
            self.save_state()
            
            return True
        except Exception as e:
            logger.error(f"Auto-update failed: {e}")
            return False
    
    def cleanup(self) -> None:
        """Cleanup enforcement rules and restore system settings"""
        logger.info("Cleaning up enforcement rules and restoring system settings")
        
        try:
            # Stop local UI
            self.stop_local_ui()
            
            # Cleanup anti-tampering system
            if self.anti_tampering:
                self.anti_tampering.cleanup()
            
            # Cleanup Windows enforcement if available
            if self.platform == 'windows' and self.windows_enforcement:
                self.windows_enforcement.cleanup()
                logger.info("Windows enforcement cleanup completed")
            
            # Stop screen time tracking
            if self.screen_time_tracker:
                self.screen_time_tracker.stop_tracking()
            
            # Ensure network is unblocked
            if self.is_network_blocked:
                self.unblock_network()
            
            # Restore hosts file if it was modified
            if self.platform == 'windows' and self.windows_enforcement:
                self.windows_enforcement.restore_hosts_file()
            
            logger.info("Agent cleanup completed successfully")
            
        except Exception as e:
            logger.error(f"Error during cleanup: {e}")
    
    def signal_handler(self, signum, frame) -> None:
        """Handle shutdown signals gracefully"""
        logger.info(f"Received signal {signum}, shutting down gracefully")
        self.should_run = False
        self.cleanup()
        sys.exit(0)
    
    def start_screen_time_tracking(self) -> bool:
        """Start screen time tracking if available"""
        if self.screen_time_tracker:
            return self.screen_time_tracker.start_tracking()
        return False
    
    def stop_screen_time_tracking(self) -> bool:
        """Stop screen time tracking if available"""
        if self.screen_time_tracker:
            return self.screen_time_tracker.stop_tracking()
        return False
    
    def track_screen_time(self) -> Optional[Dict]:
        """Track screen time and return current usage data"""
        if self.screen_time_tracker:
            self.screen_time_tracker.track_active_window()
            return self.screen_time_tracker.get_usage_summary()
        return None
    
    def report_screen_time(self) -> bool:
        """Report screen time data to backend"""
        if not self.screen_time_tracker or not self.device_id or not self.device_token:
            return False
        
        try:
            usage_summary = self.screen_time_tracker.get_usage_summary()
            
            url = f"{self.backend_url}/api/child-devices/{self.device_id}/screen-time"
            headers = {
                'Authorization': f'Bearer {self.device_token}',
                'Content-Type': 'application/json'
            }
            
            response = requests.post(url, json=usage_summary, headers=headers, timeout=10)
            response.raise_for_status()
            
            logger.debug("Screen time data reported successfully")
            return True
            
        except requests.exceptions.RequestException as e:
            logger.warning(f"Failed to report screen time: {e}")
            return False
    
    def check_for_updates(self) -> bool:
        """Check for agent updates using auto-updater"""
        if not self.auto_updater:
            return False
        
        try:
            update_available, update_info = self.auto_updater.check_for_updates()
            
            if update_available and update_info:
                logger.info(f"Update available: {self.current_version} -> {update_info.version}")
                
                # If mandatory update, download and install immediately
                if update_info.mandatory:
                    logger.warning("Mandatory update available, initiating download...")
                    self._download_and_install_update(update_info)
                else:
                    logger.info("Optional update available. User can install via tray icon.")
                
                return True
            
            return False
            
        except Exception as e:
            logger.error(f"Failed to check for updates: {e}")
            return False
    
    def _download_and_install_update(self, update_info) -> bool:
        """Download and install an update"""
        try:
            # Create backup before update
            if self.auto_updater:
                self.auto_updater.create_backup()
            
            # Download update
            def progress_callback(progress):
                logger.debug(f"Download progress: {progress:.1f}%")
            
            update_file = self.auto_updater.download_update(update_info, progress_callback)
            
            if not update_file:
                logger.error("Failed to download update")
                return False
            
            # Install update
            if self.auto_updater.install_update(update_file):
                logger.info("Update installed successfully")
                return True
            else:
                logger.error("Failed to install update")
                return False
                
        except Exception as e:
            logger.error(f"Failed to download and install update: {e}")
            return False
    
    def run(self) -> None:
        """Main agent loop"""
        logger.info("Starting ByeBut Device Agent")
        logger.info(f"Device: {self.device_name} ({self.platform})")
        logger.info(f"Backend: {self.backend_url}")
        
        local_ui_started = False

        # Personal system agent (self-optimization) no requiere enrollment —
        # corre en modo local sobre la máquina del propio usuario.
        if not self.enable_personal_optimization and not self.personal_only:
            pass
        else:
            self.enable_personal_optimization = True
            self._start_personal_system_agent()

        # Modo personal-only: solo optimización self, sin control parental.
        # Saltea enrollment, enforcement, heartbeat y pantalla — corre el
        # loop mínimo de métricas personales hasta Ctrl+C.
        if self.personal_only:
            logger.info("Modo personal-only: sin enrollment ni enforcement parental.")
            try:
                while self.should_run:
                    time.sleep(1)
            except KeyboardInterrupt:
                pass
            self.stop()
            return

        # A first-run installation has no device credentials yet. Keep the
        # local UI available so the parent can link it before enforcement starts.
        if not self.device_id or not self.device_token:
            if self.parent_user_token or self.enrollment_token:
                if not self.register_device():
                    logger.error("Registration failed. Device cannot operate without successful registration. Exiting.")
                    return
            else:
                if not self.enable_tray:
                    logger.error("Device is not linked and the local enrollment UI is disabled.")
                    return
                if not self.start_local_ui():
                    logger.error("Cannot enroll device because the local UI failed to start.")
                    self.stop_local_ui()
                    return

                local_ui_started = True
                logger.info("Waiting for the parent to link this device with a six-digit code.")
                while self.should_run and not self.device_token:
                    time.sleep(1)

                if not self.should_run or not self.device_id or not self.device_token:
                    logger.error("Device enrollment ended before valid device credentials were received.")
                    self.stop_local_ui()
                    return
        
        # Start local UI for existing devices; first-run devices already need it
        # while waiting for the parent-generated enrollment code.
        if self.enable_tray and not local_ui_started:
            self.start_local_ui()
        
        # Start screen time tracking
        if self.screen_time_tracker:
            self.start_screen_time_tracking()
        
        # Start anti-tampering watchdog
        if self.anti_tampering:
            self.anti_tampering.start_watchdog()

        # Start camera agent (detections-only "eyes" — Robot Twin FPV)
        self._start_camera_agent()

        # Telemetry uploader → device_telemetry_samples (Wearable Bridge Fase A)
        self._start_telemetry_uploader()

        # Main loop - STATE-DRIVEN (Layer 1 - Brain of 5-layer architecture)
        logger.info("Starting state-driven main loop...")
        logger.info("Architecture Layer 1: Brain - The loop asks based on state gaps, not time-based polling")
        
        last_heartbeat = 0
        last_rules_check = 0
        last_update_check = 0
        last_screen_time_report = 0
        screen_time_report_interval = 300  # Report screen time every 5 minutes
        last_state_snapshot = 0
        state_snapshot_interval = 10  # Update state snapshot every 10 seconds
        
        while self.should_run:
            current_time = time.time()
            
            # CAPA 1 - EL CEREBRO: Actualizar snapshot de estado
            if current_time - last_state_snapshot >= state_snapshot_interval:
                # Collect system metrics for state snapshot
                cpu_usage = None
                memory_usage = None
                try:
                    import psutil
                    cpu_usage = psutil.cpu_percent(interval=0.1)
                    memory_usage = psutil.virtual_memory().percent
                except Exception as e:
                    logger.debug(f"Could not collect system metrics: {e}")
                
                # Create state snapshot
                state_snapshot = StateSnapshot(
                    timestamp=current_time,
                    heartbeat_success=(self.failed_heartbeat_count == 0),
                    heartbeat_failures=self.failed_heartbeat_count,
                    enforcement_status=self.current_enforcement_status,
                    network_blocked=self.is_network_blocked,
                    last_rules_check=last_rules_check,
                    last_update_check=last_update_check,
                    screen_time_tracking=(self.screen_time_tracker is not None),
                    cpu_usage=cpu_usage,
                    memory_usage=memory_usage,
                    metadata={
                        "device_id": self.device_id,
                        "is_linked": self.is_linked
                    }
                )
                
                # Update state gap detector
                self.state_gap_detector.update_state(state_snapshot)
                last_state_snapshot = current_time
                
                # Log detector status occasionally
                if int(current_time) % 60 == 0:  # Every minute
                    detector_status = self.state_gap_detector.get_status()
                    logger.debug(f"[StateGapDetector] Status: {detector_status['pending_gaps']} pending gaps, {detector_status['hypothesis_queue']} hypotheses")
            
            # CAPA 1 - EL CEREBRO: Obtener siguiente acción basada en estado
            next_action = self.state_gap_detector.get_next_action()
            
            if next_action:
                action_type, action_context = next_action
                logger.info(f"[StateGapDetector] Executing action: {action_type}")
                
                # Ejecutar acción basada en el gap detectado
                if action_type == "retry_heartbeat":
                    # Reintentar heartbeat inmediatamente
                    if self.send_heartbeat():
                        last_heartbeat = current_time
                        self.state_gap_detector.mark_gap_resolved(
                            action_context["gap_id"],
                            {"resolution": "heartbeat_successful", "timestamp": current_time}
                        )
                    else:
                        # Incrementar retry count
                        for gap in self.state_gap_detector.pending_gaps:
                            if gap.gap_id == action_context["gap_id"]:
                                gap.retry_count += 1
                                if gap.retry_count >= gap.max_retries:
                                    # Marcar como resuelto con fallo para no reintentar infinitamente
                                    self.state_gap_detector.mark_gap_resolved(
                                        action_context["gap_id"],
                                        {"resolution": "max_retries_exceeded", "timestamp": current_time}
                                    )
                                break
                
                elif action_type == "investigate_failure":
                    # Investigar fallo (logging simple por ahora)
                    logger.warning(f"[StateGapDetector] Investigating failure: {action_context}")
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "investigated", "timestamp": current_time}
                    )
                
                elif action_type == "investigate_cpu_anomaly":
                    logger.warning(f"[StateGapDetector] CPU anomaly detected: {action_context}")
                    # Podría agregar lógica para identificar proceso que consume CPU
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "cpu_anomaly_logged", "timestamp": current_time}
                    )
                
                elif action_type == "investigate_memory_anomaly":
                    logger.warning(f"[StateGapDetector] Memory anomaly detected: {action_context}")
                    # Podría agregar lógica para identificar proceso que consume memoria
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "memory_anomaly_logged", "timestamp": current_time}
                    )
                
                elif action_type == "investigate_anomaly":
                    logger.info(f"[StateGapDetector] Investigating anomaly: {action_context}")
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "anomaly_investigated", "timestamp": current_time}
                    )
                
                elif action_type == "fetch_missing_info":
                    # Obtener información faltante (reglas o actualizaciones)
                    info_type = action_context.get("info_type", "enforcement_rules")
                    if info_type == "enforcement_rules":
                        self.check_and_apply_enforcement()
                        last_rules_check = current_time
                    elif info_type == "updates":
                        self.check_for_updates()
                        last_update_check = current_time
                    
                    if action_context.get("gap_id"):
                        self.state_gap_detector.mark_gap_resolved(
                            action_context["gap_id"],
                            {"resolution": "info_fetched", "timestamp": current_time}
                        )
                
                elif action_type == "test_hypothesis":
                    # Probar hipótesis (placeholder para implementación futura)
                    logger.info(f"[StateGapDetector] Testing hypothesis: {action_context.get('hypothesis')}")
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "hypothesis_tested", "timestamp": current_time}
                    )
                
                elif action_type == "resolve_gap":
                    logger.info(f"[StateGapDetector] Resolving gap: {action_context}")
                    self.state_gap_detector.mark_gap_resolved(
                        action_context["gap_id"],
                        {"resolution": "gap_resolved", "timestamp": current_time}
                    )
            else:
                # No hay acción específica basada en estado - usar comportamientos base
                # Send heartbeat (base behavior)
                if current_time - last_heartbeat >= self.heartbeat_interval:
                    self.send_heartbeat()
                    last_heartbeat = current_time
                
                # Check enforcement rules (base behavior)
                if current_time - last_rules_check >= self.polling_interval:
                    self.check_and_apply_enforcement()
                    last_rules_check = current_time
                
                # Check for updates (base behavior)
                if current_time - last_update_check >= self.update_check_interval:
                    self.check_for_updates()
                    last_update_check = current_time
            
            # Track and report screen time (independent of state-driven logic)
            if self.screen_time_tracker:
                self.track_screen_time()
                if current_time - last_screen_time_report >= screen_time_report_interval:
                    self.report_screen_time()
                    last_screen_time_report = current_time
            
            # Sleep for a short time to avoid busy loop
            time.sleep(5)
        
        logger.info("Device agent stopped")
    
    def unlink_device(self) -> bool:
        """Unlink device from parent account"""
        try:
            if not self.device_id or not self.device_token:
                logger.warning("Cannot unlink: device not registered")
                return False
            
            url = f"{self.backend_url}/api/child-devices/{self.device_id}/unlink"
            headers = {
                'Authorization': f'Bearer {self.device_token}'
            }
            
            response = requests.post(url, headers=headers, timeout=10)
            response.raise_for_status()
            
            # Reset device state
            self.is_linked = False
            self.device_token = None
            self.registration_code = None
            self.current_enforcement_status = 'active'
            self.is_network_blocked = False
            
            # Unblock network if it was blocked
            if self.platform == 'windows' and self.windows_enforcement:
                self.windows_enforcement.cleanup()
            
            self.save_state()
            
            logger.info("Device unlinked successfully")
            return True
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Failed to unlink device: {e}")
            return False

    def start_local_ui(self) -> bool:
        """Start the local UI (tray icon and web server)"""
        if not TRAY_ICON_AVAILABLE or not self.enable_tray:
            logger.info("Local UI disabled or not available")
            return False
        
        try:
            self.local_ui = LocalUI(self)
            if self.local_ui.start():
                logger.info("Local UI started successfully")
                return True
            else:
                logger.error("Failed to start local UI")
                return False
        except Exception as e:
            logger.error(f"Failed to start local UI: {e}")
            return False
    
    def stop_local_ui(self) -> bool:
        """Stop the local UI"""
        if self.local_ui:
            try:
                self.local_ui.stop()
                logger.info("Local UI stopped successfully")
                return True
            except Exception as e:
                logger.error(f"Failed to stop local UI: {e}")
                return False
        return False

    def _start_camera_agent(self) -> None:
        """Start the camera detection agent if enabled and enrolled.

        Lazy import: camera_agent lives in src/ and cv2 is optional — a
        missing module or camera must never break the device agent.
        """
        if not self.enable_camera:
            return
        if not self.device_token:
            logger.info("Camera agent skipped: device not enrolled yet")
            return
        try:
            try:
                from src.camera_agent import CameraAgent, DetectionEmitter
            except ImportError:
                from camera_agent import CameraAgent, DetectionEmitter  # type: ignore

            emitter = DetectionEmitter(self.backend_url, self.device_token)
            self.camera_agent = CameraAgent(
                interval_s=float(os.getenv('BYEBUT_CAMERA_INTERVAL_S', '5')),
                emitter=emitter,
            )
            if self.camera_agent.start():
                logger.info("Camera agent started (detections-only mode)")
            else:
                self.camera_agent = None
        except Exception as e:
            logger.error(f"Failed to start camera agent: {e}")
            self.camera_agent = None

    def _start_personal_system_agent(self) -> None:
        """Start the personal system optimization agent if enabled.

        Lazy import: personal_system_agent lives in src/ and must never break
        the device agent. This agent monitors performance, cleans disk,
        tracks usage, and estimates carbon footprint.

        Note: Personal optimization runs even without enrollment (self-mode).
        """
        if not self.enable_personal_optimization:
            return
        try:
            try:
                from src.personal_system_agent import PersonalSystemAgent
            except ImportError:
                from personal_system_agent import PersonalSystemAgent  # type: ignore

            self.personal_agent = PersonalSystemAgent(
                backend_url=self.backend_url,
                metrics_retention_hours=int(os.getenv('BYEBUT_METRICS_RETENTION_HOURS', '24'))
            )
            logger.info("Personal system agent started (self-optimization mode)")

            # Start widget if available
            self._start_personal_widget()
        except Exception as e:
            logger.error(f"Failed to start personal system agent: {e}")
            self.personal_agent = None

    def _start_personal_widget(self) -> None:
        """Start the personal system widget (tray icon with dashboard)."""
        if not self.personal_agent:
            return
        try:
            try:
                from src.personal_system_widget import PersonalSystemWidget
            except ImportError:
                from personal_system_widget import PersonalSystemWidget  # type: ignore

            def on_widget_shutdown():
                logger.info("Personal widget shutdown requested")

            def on_widget_updates(updates):
                # Sincronizar toggles del widget con el agente
                if self.personal_agent:
                    for key, enabled in updates.items():
                        self.personal_agent.set_module_enabled(key, enabled)
                # Refrescar checks del menú tray
                try:
                    if self.personal_widget and self.personal_widget.icon:
                        self.personal_widget.icon.update_menu()
                except Exception:
                    pass

            def metrics_provider():
                # Última muestra de métricas para el panel del dashboard
                if self.personal_agent and self.personal_agent.metrics_history:
                    from dataclasses import asdict
                    return asdict(self.personal_agent.metrics_history[-1])
                return None

            self.personal_widget = PersonalSystemWidget(
                on_shutdown=on_widget_shutdown,
                metrics_provider=metrics_provider,
            )
            # Encadenar: primero actualiza widget.modules, después propaga al agente
            _orig_cb = self.personal_widget._update_modules_callback
            def _chained(updates):
                _orig_cb(updates)
                on_widget_updates(updates)
            self.personal_widget._update_modules_callback = _chained
            self.personal_widget.start()
            logger.info("Personal system widget started (tray icon)")

            # Start metrics collection loop in background
            self._start_personal_metrics_loop()
        except Exception as e:
            logger.error(f"Failed to start personal widget: {e}")
            self.personal_widget = None

    def _start_personal_metrics_loop(self) -> None:
        """Start background loop for personal metrics collection."""
        import threading

        def metrics_loop():
            tick = 0
            while self.should_run and self.personal_agent:
                try:
                    # Collect metrics every 30 seconds
                    metrics = self.personal_agent.collect_metrics()
                    logger.debug(f"[PersonalAgent] CPU: {metrics.cpu_percent}% RAM: {metrics.ram_percent}%")

                    # Check if cleanup is needed
                    if self.personal_agent.should_cleanup():
                        stats = self.personal_agent.perform_cleanup()
                        logger.info(f"[PersonalAgent] Cleanup: {stats.total_freed_mb} MB freed")

                    # Sample de uso de apps (top procesos)
                    self.personal_agent.sample_usage()

                    # Flush de telemetría persistida (JSONL local)
                    try:
                        self.personal_agent.flush_dirty_older_than()
                    except Exception:
                        pass

                    # Sincronizar listeners de input (mouse/kb/clipboard/screen)
                    self.personal_agent.sync_input_tracker()

                    # Observador de pantalla: snapshot cada ~2 min si está habilitado
                    tick += 1
                    if tick % 4 == 0 and self.personal_agent.modules_enabled.get("ui_observer"):
                        snap = self.personal_agent.observe_screen_once()
                        if snap:
                            self.personal_agent.persist_event("ui_observer", snap)
                            logger.info(
                                f"[PersonalAgent] UI: {snap.get('process')} — "
                                f"{snap.get('title', '')[:50]} ({snap.get('element_count')} elementos)"
                            )

                    # Auditoría de archivos: cada ~30 min si está habilitado
                    if tick % 60 == 0 and self.personal_agent.modules_enabled.get("filesystem"):
                        try:
                            self.personal_agent.run_filesystem_audit(
                                root_path=os.path.expanduser("~"), max_files=100000
                            )
                        except Exception as audit_err:
                            logger.error(f"[PersonalAgent] FS audit error: {audit_err}")

                    # Destilador de telemetría: cada ~15 min — comprime lo crudo
                    # en insights canónicos y postea al backend
                    if tick % 30 == 0:
                        try:
                            if self._distiller is None:
                                try:
                                    from src.telemetry_distiller import TelemetryDistiller
                                except ImportError:
                                    from telemetry_distiller import TelemetryDistiller  # type: ignore
                                data_dir = os.path.join(
                                    os.path.dirname(os.path.abspath(__file__)), "data"
                                )
                                self._distiller = TelemetryDistiller(
                                    data_dir=data_dir, backend_url=self.backend_url
                                )
                            result = self._distiller.run(hours=24, post=True)
                            logger.info(
                                f"[PersonalAgent] Distiller: {len(result.get('modules', {}))} módulos "
                                f"destilados, posted={result.get('_posted')}"
                            )
                        except Exception as dist_err:
                            logger.error(f"[PersonalAgent] Distiller error: {dist_err}")

                    # Update widget con conteos reales por módulo
                    if self.personal_widget:
                        counts = self.personal_agent.module_counts()
                        for mod_key, count in counts.items():
                            self.personal_widget.update_module_status(
                                mod_key, True, count
                            )

                    time.sleep(30)
                except Exception as e:
                    logger.error(f"[PersonalAgent] Metrics loop error: {e}")
                    time.sleep(30)

        thread = threading.Thread(target=metrics_loop, daemon=True)
        thread.start()
        logger.info("Personal metrics loop started")

    def _start_telemetry_uploader(self) -> None:
        """Start telemetry upload to device_telemetry_samples if enrolled.

        Lazy import: telemetry_uploader lives in src/ and must never break
        the device agent. Requires device_id + device_token (enrolled).
        """
        if not self.device_id or not self.device_token:
            logger.info("Telemetry uploader skipped: device not enrolled yet")
            return
        try:
            try:
                from src.telemetry_uploader import TelemetryUploader
            except ImportError:
                from telemetry_uploader import TelemetryUploader  # type: ignore

            self.telemetry_uploader = TelemetryUploader(
                backend_url=self.backend_url,
                device_id_getter=lambda: self.device_id,
                device_token_getter=lambda: self.device_token,
            )
            self.telemetry_uploader.start()
            logger.info("Telemetry uploader started")
        except Exception as e:
            logger.error(f"Failed to start telemetry uploader: {e}")
            self.telemetry_uploader = None

    def _stop_telemetry_uploader(self) -> None:
        if self.telemetry_uploader is not None:
            try:
                self.telemetry_uploader.stop()
            except Exception as e:
                logger.error(f"Failed to stop telemetry uploader: {e}")
            self.telemetry_uploader = None
    def _stop_camera_agent(self) -> None:
        if self.camera_agent is not None:
            try:
                self.camera_agent.stop()
            except Exception as e:
                logger.error(f"Failed to stop camera agent: {e}")
            self.camera_agent = None

    def _stop_personal_system_agent(self) -> None:
        if self.personal_agent is not None:
            try:
                self.personal_agent.flush_all()
            except Exception:
                pass
            if self.personal_agent.input_tracker:
                try:
                    self.personal_agent.input_tracker.stop()
                except Exception:
                    pass
            logger.info("Personal system agent stopped")
            self.personal_agent = None
        if self.personal_widget is not None:
            self.personal_widget.stop()
            self.personal_widget = None

    def stop(self) -> None:
        """Stop the agent"""
        self.should_run = False
        self._stop_camera_agent()
        self._stop_telemetry_uploader()
        self._stop_personal_system_agent()
        
        # Cleanup storage manager
        if self.storage_manager:
            logger.info("[DeviceAgent] Stopping StorageManager...")
            self.storage_manager.stop()


def main():
    """Main entry point"""
    # Load environment variables from .env file if present
    load_env_file()
    
    parser = argparse.ArgumentParser(description='ByeBut Device Agent')
    parser.add_argument(
        '--device-name',
        type=str,
        default=os.getenv('BYEBUT_DEVICE_NAME', f"{sys_platform.node()}'s Device"),
        help='Device name (default: hostname or BYEBUT_DEVICE_NAME env var)'
    )
    parser.add_argument(
        '--platform',
        type=str,
        choices=['windows', 'mac', 'android', 'ios'],
        default='windows',
        help='Device platform (default: windows)'
    )
    parser.add_argument(
        '--backend-url',
        type=str,
        default=_default_backend_url(),
        help='Backend API URL (default: BYEBUT_BACKEND_URL env, registry value written by the installer, or http://localhost:3102)'
    )
    parser.add_argument(
        '--parent-user-id',
        type=str,
        default=os.getenv('BYEBUT_PARENT_USER_ID', None),
        help='Legacy parent identifier retained for state compatibility.'
    )
    parser.add_argument(
        '--parent-user-token',
        type=str,
        default=os.getenv('BYEBUT_PARENT_USER_TOKEN', None),
        help='Supabase user JWT required for canonical device registration.'
    )
    parser.add_argument(
        '--enrollment-token',
        type=str,
        default=os.getenv('BYEBUT_ENROLLMENT_TOKEN', None),
        help='One-time enrollment token generated by the parent dashboard.'
    )
    parser.add_argument(
        '--polling-interval',
        type=int,
        default=30,
        help='Enforcement polling interval in seconds (default: 30)'
    )
    parser.add_argument(
        '--heartbeat-interval',
        type=int,
        default=15,
        help='Heartbeat interval in seconds (default: 15)'
    )
    parser.add_argument(
        '--enable-tray',
        type=lambda x: x.lower() in ['true', '1', 'yes'],
        default=True,
        help='Enable system tray icon (default: true)'
    )
    parser.add_argument(
        '--enable-updater',
        type=lambda x: x.lower() in ['true', '1', 'yes'],
        default=True,
        help='Enable auto-update checks (default: true)'
    )
    parser.add_argument(
        '--storage',
        type=str,
        choices=['local', 'cloud', 'hybrid'],
        default=os.getenv('BYEBUT_STORAGE_MODE', 'cloud'),
        help='Storage mode: local (SQLite only), cloud (server), or hybrid (both). Default: cloud'
    )
    parser.add_argument(
        '--enable-anti-tampering',
        type=lambda x: x.lower() in ['true', '1', 'yes'],
        default=True,
        help='Enable anti-tampering protection (default: true)'
    )
    parser.add_argument(
        '--enable-camera',
        type=lambda x: x.lower() in ['true', '1', 'yes'],
        default=os.getenv('BYEBUT_CAMERA_ENABLED', '0').lower() in ('1', 'true', 'yes'),
        help='Enable camera detections agent - detections only, no raw frames (default: BYEBUT_CAMERA_ENABLED env or false)'
    )
    parser.add_argument(
        '--enable-personal-optimization',
        action='store_true',
        default=os.getenv('BYEBUT_PERSONAL_OPTIMIZATION_ENABLED', '0').lower() in ('1', 'true', 'yes'),
        help='Enable personal system optimization agent - monitors performance, cleans disk, tracks usage, carbon footprint (default: BYEBUT_PERSONAL_OPTIMIZATION_ENABLED env or false)'
    )
    parser.add_argument(
        '--personal-only',
        action='store_true',
        default=os.getenv('BYEBUT_PERSONAL_ONLY', '0').lower() in ('1', 'true', 'yes'),
        help='Run ONLY personal self-optimization modules — no parental control, no enrollment, no enforcement (default: BYEBUT_PERSONAL_ONLY env or false)'
    )
    parser.add_argument(
        '--log-level',
        type=str,
        choices=['DEBUG', 'INFO', 'WARNING', 'ERROR'],
        default=os.getenv('BYEBUT_LOG_LEVEL', 'INFO'),
        help='Logging level (default: INFO or BYEBUT_LOG_LEVEL env var)'
    )
    
    args = parser.parse_args()
    
    # Set log level
    logging.getLogger().setLevel(getattr(logging, args.log_level))
    
    # Create and run agent
    agent = DeviceAgent(
        device_name=args.device_name,
        platform=args.platform,
        backend_url=args.backend_url,
        parent_user_id=args.parent_user_id,
        parent_user_token=args.parent_user_token,
        enrollment_token=args.enrollment_token,
        storage_mode=args.storage
    )
    agent.polling_interval = args.polling_interval
    agent.heartbeat_interval = args.heartbeat_interval
    agent.enable_tray = args.enable_tray
    agent.enable_camera = args.enable_camera
    agent.enable_personal_optimization = args.enable_personal_optimization or args.personal_only
    agent.personal_only = args.personal_only
    
    # Disable updater if requested
    if not args.enable_updater and agent.auto_updater:
        agent.auto_updater = None
        logger.info("Auto-updater disabled")
    
    # Disable anti-tampering if requested
    if not args.enable_anti_tampering and agent.anti_tampering:
        agent.anti_tampering = None
        logger.info("Anti-tampering disabled")
    
    try:
        agent.run()
    except KeyboardInterrupt:
        logger.info("Received keyboard interrupt, stopping...")
        agent.stop()


if __name__ == '__main__':
    main()
