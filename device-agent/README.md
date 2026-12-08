# ByeBut Device Agent - Notas técnicas

Este README contiene documentación histórica de implementación; no es una guía de instalación para familias ni una declaración de disponibilidad de producción. Varias instrucciones antiguas sobre el MSI, registro automático, puertos y plataformas no coinciden con el código actual.

El procedimiento de prueba vigente en Windows debe documentarse antes de distribuir el agente. El instalador MSI/EXE no debe distribuirse a usuarios: no recibe el token de enrolamiento de un solo uso y su servicio de Windows no garantiza una sesión interactiva para la bandeja.

Estado comprobado: agente Python para pruebas en Windows. El rastreo de tiempo y la aplicación de reglas dependen de módulos de Windows y permisos del sistema. macOS, Linux, Android e iOS no cuentan aquí con enforcement funcional.

## 🎯 Features - 100% Complete

### Core Functionality

- ✅ **Device registration** with backend
- ✅ **Periodic polling** of enforcement rules (configurable interval)
- ✅ **Heartbeat reporting** with unlock token mechanism
- ✅ **Real network blocking** using Windows Firewall
- ✅ **DNS filtering** via hosts file and firewall rules
- ✅ **Application blocking** with process termination
- ✅ **Screen time tracking** with detailed analytics
- ✅ **System tray icon** with local UI
- ✅ **Auto-update system** with secure downloads
- ✅ **Anti-tampering protection** with file integrity monitoring

### Security Features

- 🔒 **Unlock token mechanism** for secure enforcement
- 🔒 **Process watchdog** to prevent termination
- 🔒 **File integrity verification** to detect tampering
- 🔒 **Registry monitoring** for unauthorized changes
- 🔒 **Critical process protection** on Windows
- 🔒 **Secure update downloads** with checksum verification

### User Experience

- 🎨 **System tray icon** for easy access
- 🎨 **Local web dashboard** on http://127.0.0.1:8083
- 🎨 **Registration code display** with copy functionality
- 🎨 **Real-time status monitoring**
- 🎨 **Usage statistics** and reports
- 🎨 **Parental controls interface**

## 📋 Installation

### Prerequisites

**For Users:**

- **Windows 10/11**: 64-bit
- **Administrative privileges**: Required for enforcement features
- **Network connectivity**: For backend communication
- **No Python installation required** - Included in installer

**For Developers:**

- **Python 3.8+**: Required for building
- **PyInstaller**: For creating standalone executable
- **WiX Toolset**: For creating Windows installer

### Method 1: MSI Installer (Recommended for Users)

For production deployment, use the Windows installer:

1. Build the installer:

```bash
cd device-agent/installer
build_installer.bat
```

2. Run the generated MSI:

```bash
output\ByeButAgent.msi
```

The installer will:

- Install the standalone agent executable
- Install as a Windows service
- Create start menu shortcuts
- Configure auto-start on boot
- Set up system tray icon
- **No Python installation required**

### Method 2: Manual Installation (For Developers)

1. Navigate to the device-agent directory:

```bash
cd device-agent
```

2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Run the agent:

```bash
python main.py --device-name "iPad de Juan" --platform windows --backend-url http://localhost:3102
```

## 🚀 Usage

### For Installed Users (MSI)

After installation via MSI:

- The agent runs automatically as a Windows service
- Access the local dashboard at http://127.0.0.1:8081
- Use the system tray icon for quick access
- Registration code is displayed in the dashboard

### For Developers

When running manually (not via MSI installer):

### Command Line Options

**For manual Python execution:**

```bash
python main.py [OPTIONS]
```

**For standalone executable:**

```bash
ByeButAgent.exe [OPTIONS]
```

**Options:**

- `--device-name`: Device name (default: hostname)
- `--platform`: Platform (windows, mac, android, ios, default: windows)
- `--backend-url`: Backend API URL (default: http://localhost:3102)
- `--polling-interval`: Enforcement polling interval in seconds (default: 30)
- `--heartbeat-interval`: Heartbeat interval in seconds (default: 15)
- `--enable-tray`: Enable system tray icon (default: true)
- `--enable-updater`: Enable auto-update checks (default: true)
- `--enable-anti-tampering`: Enable anti-tampering protection (default: true)

### Examples

**Basic usage (Python):**

```bash
python main.py --device-name "Laptop de Sofía" --platform windows
```

**Basic usage (Standalone):**

```bash
ByeButAgent.exe --device-name "Laptop de Sofía" --platform windows
```

**Production with backend:**

```bash
python main.py --device-name "Laptop de Sofía" --backend-url https://api.byebut.com
# or
ByeButAgent.exe --device-name "Laptop de Sofía" --backend-url https://api.byebut.com
```

**Development mode:**

```bash
python main.py --device-name "Dev Device" --polling-interval 10 --heartbeat-interval 5
```

**Quick test (register + one heartbeat):**

```bash
python register_and_heartbeat.py --device-name "Test Device" --backend-url http://localhost:3102
```

### `make main-late` — Run agent against local backend

The exact command to start `main.py` in "late" mode (pointing at local Express server) using environment variables:

```bash
# Set required env vars first (values from your .env or .env.local)
export BYEBUT_BACKEND_URL=<BYEBUT_BACKEND_URL>
export BYEBUT_DEVICE_NAME=<BYEBUT_DEVICE_NAME>
export BYEBUT_PARENT_USER_ID=<BYEBUT_PARENT_USER_ID>

python main.py \
  --backend-url "$BYEBUT_BACKEND_URL" \
  --device-name "$BYEBUT_DEVICE_NAME" \
  --platform windows \
  --polling-interval 30 \
  --heartbeat-interval 15
```

Or in one line (Windows PowerShell):

```powershell
$env:BYEBUT_BACKEND_URL="<BYEBUT_BACKEND_URL>"
$env:BYEBUT_DEVICE_NAME="<BYEBUT_DEVICE_NAME>"
python main.py --platform windows --polling-interval 30 --heartbeat-interval 15
```

**Required env vars:**

- `BYEBUT_BACKEND_URL` — Express server URL (e.g. `http://localhost:3102`)
- `BYEBUT_DEVICE_NAME` — Human-readable device name
- `BYEBUT_PARENT_USER_ID` — UUID del usuario parent (para registro automático)

**Optional env vars:**

- `BYEBUT_LOG_LEVEL` — `DEBUG | INFO | WARNING | ERROR` (default: `INFO`)

## 📱 Registration Flow

1. **First Run**: The agent registers with the backend
2. **Code Generation**: A registration code is generated
3. **Parent Linking**: Parents use the code in the dashboard
4. **Enforcement**: Once linked, enforcement rules are applied
5. **Monitoring**: Screen time and activity are tracked

### Registration Code Access

- **Via Console**: Displayed on first run
- **Via Tray Icon**: Right-click → "Código de Registro"
- **Via Web Dashboard**: http://127.0.0.1:8081

## 🔧 Enforcement Capabilities

### Network Blocking

**Full Network Block:**

```python
# Blocks all network traffic
agent.block_network(reason="Parental control")
```

**DNS Filtering:**

```python
# Blocks specific DNS servers
agent.block_dns_servers(['8.8.8.8', '1.1.1.1'])
```

**Domain Blocking:**

```python
# Blocks specific domains via hosts file
agent.block_domains(['facebook.com', 'twitter.com'])
```

### Application Control

**Block Application:**

```python
# Blocks specific executable
agent.block_application('C:\\Games\\game.exe')
```

**Kill Blocked Apps:**

```python
# Terminates running blocked applications
agent.kill_blocked_applications()
```

### Screen Time Tracking

**Start Tracking:**

```python
agent.start_screen_time_tracking()
```

**Get Usage Summary:**

```python
summary = agent.screen_time_tracker.get_usage_summary()
# Returns: total time, top apps, category breakdown
```

**Report to Backend:**

```python
agent.report_screen_time()
```

## 🖥️ Local Dashboard

The agent includes a local web dashboard for parental controls:

**Access:** http://127.0.0.1:8081

**Features:**

- Device status monitoring
- Enforcement control (block/unblock network)
- Registration code display
- Usage statistics
- Settings configuration
- Device unlinking

## 🔄 Auto-Update System

The agent automatically checks for updates every 24 hours:

**Update Process:**

1. Check for updates from server
2. Download update package with verification
3. Create backup of current installation
4. Install update silently
5. Restart agent with new version

**Manual Update Check:**

```python
agent.check_for_updates(force=True)
```

## 🛡️ Anti-Tampering System

The agent includes multiple layers of protection:

**File Integrity Monitoring:**

- Monitors critical files for modifications
- Detects deletions and unauthorized changes
- Automatic recovery from backups

**Process Protection:**

- Watchdog monitors agent process
- Automatic restart if terminated
- Critical process flags on Windows

**Registry Monitoring:**

- Monitors registry keys for changes
- Detects unauthorized modifications
- Alerts on suspicious activity

**Suspicious Process Detection:**

- Detects debugging tools
- Identifies network analyzers
- Flags reverse engineering tools

## 📊 State Persistence

The agent saves state to `agent_state.json`:

**Stored Information:**

- Device ID and token
- Registration code
- Link status
- Enforcement status
- Network blocking state
- Current version

**Additional Files:**

- `screen_time_usage.json` - Screen time data
- `daily_usage.json` - Daily usage summaries
- `update_state.json` - Update system state

## 🔍 Logging

**Log Format:**

```
2026-07-30 22:34:56 - __main__ - INFO - Starting ByeBut Device Agent
2026-07-30 22:34:57 - windows_enforcement - INFO - Network blocking activated
2026-07-30 22:34:58 - screen_time_tracker - DEBUG - Tracking active window
```

**Log Levels:**

- DEBUG: Detailed diagnostic information
- INFO: General operational messages
- WARNING: Warning messages
- ERROR: Error messages

**Log Output:**

- Console stdout/stderr
- Optional file logging (configurable)

## 🛠️ Troubleshooting

### Device Not Registering

**Symptoms:** Registration fails with connection error

**Solutions:**

- Verify backend URL is correct
- Check backend is running and accessible
- Test network connectivity
- Verify firewall allows outbound connections

### Enforcement Not Working

**Symptoms:** Rules not being applied

**Solutions:**

- Verify device is linked in parent dashboard
- Check device token is valid
- Ensure agent has administrative privileges
- Test enforcement via local dashboard
- Check Windows Firewall status

### Screen Time Not Tracking

**Symptoms:** No usage data being collected

**Solutions:**

- Verify screen time tracker is initialized
- Check that tracking is started
- Ensure no other security software is interfering
- Test with manual tracking command

### Service Not Starting

**Symptoms:** Windows service fails to start

**Solutions:**

- Check Event Viewer for error details
- Verify Python installation is accessible
- Ensure service has proper permissions
- Test running agent manually first

## 🚀 Development

### Development Setup

```bash
# Install development dependencies
pip install -r requirements.txt

# Run in development mode
python main.py --device-name "Dev Device" --polling-interval 10
```

### Testing

**Test Individual Modules:**

```bash
# Test enforcement
python windows_enforcement.py

# Test screen time tracker
python screen_time_tracker.py

# Test auto-updater
python auto_updater.py

# Test anti-tampering
python anti_tampering.py
```

### Debugging

**Enable Debug Logging:**

```bash
python main.py --log-level DEBUG
```

**Test Backend Connection:**

```bash
curl http://localhost:3102/api/health
```

## 📦 Deployment

### Building the Installer

**For creating the distributable MSI:**

```bash
cd device-agent/installer
build_installer.bat
```

This process:

1. Installs PyInstaller if needed
2. Installs Python dependencies
3. Creates standalone executable with PyInstaller
4. Builds Windows MSI installer
5. Optionally signs the installer

**Detailed build guide:** See `installer/PYINSTALLER_BUILD_GUIDE.md`

### Production Deployment

**For Family Use:**

1. Build Windows installer
2. Distribute MSI to parents
3. Parents install with admin privileges
4. Device registers automatically
5. Parents link via dashboard

**For Enterprise Deployment:**

```bash
# Silent installation
msiexec /i ByeButAgent.msi /quiet /norestart

# Custom backend URL
msiexec /i ByeButAgent.msi BYEBUT_BACKEND_URL="https://api.byebut.com" /quiet
```

### Configuration Management

**Environment Variables:**

- `BYEBUT_BACKEND_URL`: Backend API URL
- `BYEBUT_DEVICE_NAME`: Device name
- `BYEBUT_LOG_LEVEL`: Logging level
- `BYEBUT_UPDATE_SERVER`: Update server URL

**Configuration File:**
Create `.env` file in agent directory:

```
BYEBUT_BACKEND_URL=https://api.byebut.com
BYEBUT_DEVICE_NAME=Family Laptop
BYEBUT_LOG_LEVEL=INFO
```

## 🔐 Security Considerations

### Administrative Privileges

The agent requires administrative privileges for:

- Windows Firewall management
- Network adapter control
- Process termination
- File system modifications
- Service installation

### Data Protection

- All communication uses HTTPS
- Device tokens are stored securely
- Screen time data is encrypted at rest
- Updates are verified with checksums

### Privacy

- Only collects necessary usage data
- Data is transmitted securely to backend
- Parents control data retention policies
- GDPR compliance features included

## 📞 Support

### Getting Help

- **Documentation**: Check this README first
- **Logs**: Review agent logs for errors
- **Dashboard**: Check local dashboard for status
- **Backend**: Verify backend is operational

### Contact

For issues or questions:

- Email: support@byebut.com
- Documentation: <https://docs.byebut.com>
- Community: <https://community.byebut.com>

## 🗺️ Roadmap

### Future Enhancements

- **Android Support**: VPN-based enforcement
- **iOS Support**: MDM integration
- **macOS Support**: Native enforcement
- **Linux Support**: iptables-based enforcement
- **Advanced Filtering**: Content-aware filtering
- **AI-Based Insights**: Usage pattern analysis
- **Geofencing**: Location-based rules
- **Time Banking**: Flexible time allowances

## 📄 License

Proprietary - Copyright © 2026 ByeBut

## 🙏 Acknowledgments

Built with:

- Python 3.8+
- psutil for system monitoring
- pywin32 for Windows integration
- Flask for local web server
- pystray for system tray icon
- WiX Toolset for installer creation
