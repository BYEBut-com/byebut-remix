# BYEBUT PROPRIETARY - TRADE SECRET
# Copyright (c) 2026 ByeBut. All rights reserved.
# Unauthorized use, distribution, or modification is strictly prohibited.

"""
ByeBut Device Agent - System Tray Icon and Local UI
Implements a system tray icon and local web interface for parental controls.
"""

import threading
import logging
import webbrowser
import os
from typing import Optional, Callable
from flask import Flask, render_template_string, jsonify, request
import pystray
from PIL import Image, ImageDraw, ImageFont
import tkinter as tk
from tkinter import messagebox, simpledialog
import time

logger = logging.getLogger(__name__)

# Import QR code generator
try:
    from qr_generator import qr_generator
    QR_GENERATOR_AVAILABLE = True
except ImportError:
    QR_GENERATOR_AVAILABLE = False
    logger.warning("QR code generator not available")


class TrayIcon:
    """
    System tray icon for Windows providing quick access to parental controls.
    """
    
    def __init__(self, agent):
        self.agent = agent
        self.icon = None
        self.running = False
        self.icon_thread = None
        
        # Create icon image
        self.icon_image = self._create_icon_image()
        
        # Define menu options
        self.menu_options = self._create_menu()
    
    def _create_icon_image(self) -> Image.Image:
        """Create a simple icon image for the tray"""
        # Create a simple icon with "BB" text
        width = 64
        height = 64
        image = Image.new('RGB', (width, height), color=(0, 120, 136))  # Teal background
        draw = ImageDraw.Draw(image)
        
        # Draw "BB" text
        try:
            font = ImageFont.truetype("arial.ttf", 40)
        except:
            font = ImageFont.load_default()
        
        text = "BB"
        bbox = draw.textbbox((0, 0), text, font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        
        position = ((width - text_width) // 2, (height - text_height) // 2)
        draw.text(position, text, fill=(255, 255, 255), font=font)
        
        return image
    
    def _create_menu(self) -> pystray.Menu:
        """Create the context menu for the tray icon"""
        menu_items = [
            pystray.MenuItem("Ver Estado", self.show_status, default=True),
            pystray.MenuItem("Dashboard Local", self.open_local_dashboard),
            pystray.MenuItem("Vincular Dispositivo", self.show_link_dialog),
        ]
        
        menu_items.extend([
            pystray.MenuItem("Estadísticas de Uso", self.show_usage_stats),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Configuración", self.open_settings),
            pystray.MenuItem("Ayuda", self.show_help),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Salir", self.quit, default=False)
        ])
        
        return pystray.Menu(*menu_items)
    
    def show_link_dialog(self, icon=None, item=None) -> None:
        """Dialog to link this device using the 6-digit code from the parent dashboard"""
        def show_dialog():
            root = tk.Tk()
            root.title("Vincular Dispositivo - ByeBut")
            root.geometry("380x220")
            root.resizable(False, False)

            if getattr(self.agent, 'is_linked', False):
                tk.Label(
                    root,
                    text="Este dispositivo ya está vinculado a una cuenta.",
                    font=('Arial', 11),
                    wraplength=340,
                    justify='center'
                ).pack(pady=30)
                tk.Button(root, text="Cerrar", command=root.destroy).pack()
                root.mainloop()
                return

            tk.Label(
                root,
                text="Ingresá el código de seis dígitos que generó una persona adulta en el panel familiar:",
                font=('Arial', 10),
                wraplength=340,
                justify='center'
            ).pack(pady=(20, 10))

            code_var = tk.StringVar()
            entry = tk.Entry(root, textvariable=code_var, font=('Arial', 18),
                             justify='center', width=10, relief='solid', bd=1)
            entry.pack(pady=5)
            entry.focus_set()

            status_var = tk.StringVar()
            tk.Label(root, textvariable=status_var, fg='#b91c1c',
                     font=('Arial', 9), wraplength=340, justify='center').pack(pady=5)

            def do_link():
                code = code_var.get()
                status_var.set('Vinculando...')
                root.update_idletasks()
                ok, message = self.agent.claim_with_code(code)
                if ok:
                    messagebox.showinfo("Vinculación Exitosa", message)
                    root.destroy()
                else:
                    status_var.set(message)

            button_frame = tk.Frame(root)
            button_frame.pack(pady=10)
            tk.Button(button_frame, text="Vincular", width=12,
                      command=do_link, bg='#0d9488', fg='white').pack(side=tk.LEFT, padx=5)
            tk.Button(button_frame, text="Cancelar", width=12,
                      command=root.destroy).pack(side=tk.LEFT, padx=5)

            root.bind('<Return>', lambda e: do_link())
            root.mainloop()

        threading.Thread(target=show_dialog, daemon=True).start()

    def show_status(self, icon=None, item=None) -> None:
        """Show current device status"""
        status = self._get_status_text()
        self._show_message("Estado del Dispositivo", status)
    
    def open_local_dashboard(self, icon=None, item=None) -> None:
        """Open the local web dashboard"""
        if self.local_server:
            webbrowser.open(f'http://127.0.0.1:{self.local_server.port}')
        else:
            self._show_message("Error", "Dashboard local no disponible")
    
    def show_registration_code(self, icon=None, item=None) -> None:
        """Show the registration code for linking"""
        if self.agent.registration_code:
            code = self.agent.registration_code
            self._show_message(
                "Código de Registro",
                f"Usa este código en el dashboard parental:\n\n{code}\n\nCopia el código para vincular este dispositivo.",
                copy_text=code
            )
        else:
            self._show_message("Código de Registro", "No hay código de registro disponible")
    
    def show_qr_code(self, icon=None, item=None) -> None:
        """Show QR code for device linking (inverted flow)"""
        if not QR_GENERATOR_AVAILABLE:
            self._show_message("QR Code", "Generador de QR no disponible. Usa el código manual.")
            return
            
        if self.agent.registration_code:
            try:
                # Generate QR code with instructions
                qr_img = qr_generator.generate_pairing_qr_with_instructions(
                    self.agent.registration_code,
                    self.agent.device_name
                )
                
                # Save to temporary file
                import tempfile
                temp_dir = tempfile.gettempdir()
                qr_path = os.path.join(temp_dir, "byebut_qr_code.png")
                qr_generator.save_qr_to_file(qr_img, qr_path)
                
                # Show QR code in a dialog
                self._show_qr_dialog(qr_path)
                
            except Exception as e:
                logger.error(f"Failed to show QR code: {e}")
                self._show_message("QR Code", "Error al generar QR code. Usa el código manual.")
        else:
            self._show_message("QR Code", "No hay código de registro disponible")
    
    def show_usage_stats(self, icon=None, item=None) -> None:
        """Show screen time usage statistics"""
        if self.agent.screen_time_tracker:
            summary = self.agent.screen_time_tracker.get_usage_summary()
            stats_text = self._format_usage_stats(summary)
            self._show_message("Estadísticas de Uso", stats_text)
        else:
            self._show_message("Estadísticas", "Tracking de tiempo no disponible")
    
    def open_settings(self, icon=None, item=None) -> None:
        """Open settings dialog"""
        self._show_settings_dialog()
    
    def show_help(self, icon=None, item=None) -> None:
        """Show help information"""
        help_text = """
ByeBut Family Agent v1.0

Este monitorea el uso del dispositivo y aplica
reglas de control parental configuradas por los padres.

Para soporte, contacta a support@byebut.com
        """
        self._show_message("Ayuda", help_text.strip())
    
    def quit(self, icon=None, item=None) -> None:
        """Quit the application"""
        self.running = False
        if self.icon:
            self.icon.stop()
        if self.agent:
            self.agent.cleanup()
    
    def _get_status_text(self) -> str:
        """Get formatted status text"""
        status_lines = [
            f"Device ID: {self.agent.device_id or 'No registrado'}",
            f"Estado: {'Vinculado' if self.agent.is_linked else 'No vinculado'}",
            f"Enforcement: {self.agent.current_enforcement_status}",
            f"Network: {'Bloqueado' if self.agent.is_network_blocked else 'Activo'}",
            f"Platform: {self.agent.platform}",
        ]
        
        if self.agent.screen_time_tracker:
            summary = self.agent.screen_time_tracker.get_usage_summary()
            total_minutes = summary['today']['total_minutes']
            status_lines.append(f"Tiempo hoy: {total_minutes:.1f} minutos")
        
        return '\n'.join(status_lines)
    
    def _format_usage_stats(self, summary: dict) -> str:
        """Format usage statistics for display"""
        lines = [
            f"Tiempo total hoy: {summary['today']['total_minutes']:.1f} minutos",
            f"Aplicaciones usadas: {summary['today']['app_count']}",
            "",
            "Top aplicaciones:"
        ]
        
        for app in summary['today']['top_apps'][:5]:
            lines.append(f"  {app['name']}: {app['seconds']/60:.1f} min")
        
        if summary['today']['category_breakdown']:
            lines.append("")
            lines.append("Por categoría:")
            for category, seconds in summary['today']['category_breakdown'].items():
                lines.append(f"  {category}: {seconds/60:.1f} min")
        
        return '\n'.join(lines)
    
    def _show_message(self, title: str, message: str, copy_text: str = None) -> None:
        """Show a message dialog (thread-safe)"""
        def show_dialog():
            root = tk.Tk()
            root.withdraw()  # Hide main window
            
            if copy_text:
                # Add copy button functionality
                result = messagebox.askyesno(
                    title,
                    f"{message}\n\n¿Copiar al portapapeles?",
                    icon='info'
                )
                if result:
                    root.clipboard_clear()
                    root.clipboard_append(copy_text)
                    messagebox.showinfo("Copiado", "Texto copiado al portapapeles")
            else:
                messagebox.showinfo(title, message, icon='info')
            
            root.destroy()
        
        # Run in separate thread to avoid blocking
        threading.Thread(target=show_dialog, daemon=True).start()
    
    def _show_settings_dialog(self) -> None:
        """Show settings dialog"""
        def show_dialog():
            root = tk.Tk()
            root.title("Configuración ByeBut")
            root.geometry("400x300")
            
            # Create settings UI
            tk.Label(root, text="Configuración del Agente", font=('Arial', 12, 'bold')).pack(pady=10)
            
            # Tracking interval
            tk.Label(root, text="Intervalo de tracking (segundos):").pack()
            interval_var = tk.StringVar(value=str(self.agent.polling_interval))
            tk.Entry(root, textvariable=interval_var).pack()
            
            # Heartbeat interval
            tk.Label(root, text="Intervalo de heartbeat (segundos):").pack()
            heartbeat_var = tk.StringVar(value=str(self.agent.heartbeat_interval))
            tk.Entry(root, textvariable=heartbeat_var).pack()
            
            # Buttons
            button_frame = tk.Frame(root)
            button_frame.pack(pady=20)
            
            def save_settings():
                try:
                    self.agent.polling_interval = int(interval_var.get())
                    self.agent.heartbeat_interval = int(heartbeat_var.get())
                    self.agent.save_state()
                    messagebox.showinfo("Guardado", "Configuración guardada exitosamente")
                    root.destroy()
                except ValueError:
                    messagebox.showerror("Error", "Valores inválidos")
            
            tk.Button(button_frame, text="Guardar", command=save_settings).pack(side=tk.LEFT, padx=5)
            tk.Button(button_frame, text="Cancelar", command=root.destroy).pack(side=tk.LEFT, padx=5)
            
            root.mainloop()
        
        threading.Thread(target=show_dialog, daemon=True).start()
    
    def _show_qr_dialog(self, qr_path: str) -> None:
        """Show QR code in a dialog window"""
        def show_dialog():
            root = tk.Tk()
            root.title("ByeBut - Código QR de Vinculación")
            root.geometry("550x650")
            
            # Create QR code display
            tk.Label(root, text="Escanea este QR con tu celular", font=('Arial', 14, 'bold')).pack(pady=10)
            
            try:
                # Load and display QR code image
                from PIL import Image, ImageTk
                qr_image = Image.open(qr_path)
                qr_photo = ImageTk.PhotoImage(qr_image)
                
                qr_label = tk.Label(root, image=qr_photo)
                qr_label.image = qr_photo  # Keep reference
                qr_label.pack(pady=10)
                
            except Exception as e:
                logger.error(f"Failed to load QR image: {e}")
                tk.Label(root, text="Error al cargar QR code", fg='red').pack()
            
            # Instructions
            instructions = (
                "1. Abre la app ByeBut en tu celular\n"
                "2. Ve a 'Agregar dispositivo'\n"
                "3. Selecciona 'Escanear QR'\n"
                "4. Apunta tu cámara a este código"
            )
            tk.Label(root, text=instructions, justify=tk.LEFT, font=('Arial', 10)).pack(pady=10)
            
            # Manual code fallback
            if self.agent.registration_code:
                tk.Label(root, text="O ingresa este código manualmente:", font=('Arial', 10, 'bold')).pack(pady=5)
                code_label = tk.Label(root, text=self.agent.registration_code, 
                                     font=('Arial', 20, 'bold'), fg='#0078d4')
                code_label.pack(pady=5)
                
                def copy_code():
                    root.clipboard_clear()
                    root.clipboard_append(self.agent.registration_code)
                    messagebox.showinfo("Copiado", "Código copiado al portapapeles")
                
                tk.Button(root, text="Copiar Código", command=copy_code).pack(pady=5)
            
            # Close button
            tk.Button(root, text="Cerrar", command=root.destroy, width=15).pack(pady=20)
            
            root.mainloop()
        
        threading.Thread(target=show_dialog, daemon=True).start()
    
    def start(self) -> bool:
        """Start the tray icon"""
        try:
            if self.running:
                logger.warning("Tray icon is already running")
                return True
            
            logger.info("Starting system tray icon")
            self.running = True
            
            # Create and run icon in separate thread
            self.icon = pystray.Icon(
                "ByeBut",
                self.icon_image,
                "ByeBut Family Agent",
                self.menu_options
            )
            
            self.icon_thread = threading.Thread(target=self.icon.run, daemon=True)
            self.icon_thread.start()

            logger.info("System tray icon started successfully")

            # First-run UX: si el dispositivo no está vinculado, abrir el
            # diálogo de código automáticamente (instalar → tipear código → listo)
            if not getattr(self.agent, 'is_linked', False):
                def _auto_link_prompt():
                    time.sleep(3)
                    try:
                        self.show_link_dialog()
                    except Exception as e:
                        logger.warning(f"Auto link prompt failed: {e}")
                threading.Thread(target=_auto_link_prompt, daemon=True).start()

            return True
            
        except Exception as e:
            logger.error(f"Failed to start tray icon: {e}")
            return False
    
    def stop(self) -> bool:
        """Stop the tray icon"""
        try:
            if not self.running:
                return True
            
            logger.info("Stopping system tray icon")
            self.running = False
            
            if self.icon:
                self.icon.stop()
            
            logger.info("System tray icon stopped successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to stop tray icon: {e}")
            return False


class LocalWebServer:
    """
    Local web server for parental control interface.
    Runs on http://127.0.0.1:8097 by default. The port can be overridden
    with BYEBUT_LOCAL_UI_PORT; 8083 belongs to rust-media-sidecar.
    """
    
    def __init__(self, agent):
        self.agent = agent
        self.app = Flask(__name__)
        self.server_thread = None
        self.running = False
        try:
            configured_port = int(os.getenv('BYEBUT_LOCAL_UI_PORT', '8097'))
        except (TypeError, ValueError):
            configured_port = 8097
        self.port = (
            configured_port
            if 1024 <= configured_port <= 65535 and configured_port != 8083
            else 8097
        )
        
        # Setup routes
        self._setup_routes()
    
    def _setup_routes(self) -> None:
        """Setup Flask routes"""
        
        @self.app.route('/')
        def index():
            """Main dashboard page"""
            return render_template_string(self._get_dashboard_template())
        
        @self.app.route('/api/status')
        def status():
            """Get device status"""
            return jsonify(self._get_status_data())

        @self.app.route('/api/enroll', methods=['POST'])
        def enroll():
            """Claim the parent-generated enrollment code from the local UI."""
            if request.host.split(':')[0].lower() not in {'127.0.0.1', 'localhost'}:
                return jsonify({'success': False, 'message': 'Local access only'}), 403

            origin = request.headers.get('Origin')
            if origin and origin.rstrip('/') != request.host_url.rstrip('/'):
                return jsonify({'success': False, 'message': 'Cross-origin request rejected'}), 403

            payload = request.get_json(silent=True)
            if not isinstance(payload, dict):
                return jsonify({'success': False, 'message': 'A JSON object is required'}), 400

            manual_code = payload.get('manual_code')
            if isinstance(manual_code, str):
                manual_code = manual_code.strip()
            if (
                not isinstance(manual_code, str)
                or len(manual_code) != 6
                or not manual_code.isascii()
                or not manual_code.isdecimal()
            ):
                return jsonify({'success': False, 'message': 'Enter the six-digit parent code'}), 400

            success, message = self.agent.claim_with_code(manual_code)
            return jsonify({'success': success, 'message': message}), 200 if success else 400
        
        @self.app.route('/api/usage')
        def usage():
            """Get screen time usage data"""
            if self.agent.screen_time_tracker:
                return jsonify(self.agent.screen_time_tracker.get_usage_summary())
            return jsonify({'error': 'Screen time tracking not available'})
        
        @self.app.route('/api/enforcement', methods=['GET', 'POST'])
        def enforcement():
            """Get or set enforcement status"""
            if request.method == 'GET':
                return jsonify({
                    'status': self.agent.current_enforcement_status,
                    'network_blocked': self.agent.is_network_blocked
                })
            else:
                if not self.agent.is_linked:
                    return jsonify({
                        'success': False,
                        'error': 'DEVICE_NOT_LINKED',
                        'message': 'Vinculá el dispositivo desde el panel familiar antes de aplicar reglas.',
                    }), 403

                # Set enforcement status
                data = request.json
                action = data.get('action')
                
                if action == 'block':
                    success = self.agent.block_network(reason="Manual block from local UI")
                elif action == 'unblock':
                    success = self.agent.unblock_network()
                else:
                    return jsonify({'error': 'Invalid action'}), 400
                
                return jsonify({'success': success})
        
        @self.app.route('/api/unlink', methods=['POST'])
        def unlink():
            """Unlink device from parent account"""
            if not self.agent.is_linked:
                return jsonify({
                    'success': False,
                    'error': 'DEVICE_NOT_LINKED',
                    'message': 'Este dispositivo todavía no está vinculado.',
                }), 403

            success = self.agent.unlink_device()
            return jsonify({'success': success})
        
        @self.app.route('/api/restart', methods=['POST'])
        def restart():
            """Restart the agent"""
            return jsonify({'success': True, 'message': 'Agent restart requested'})
    
    def _get_status_data(self) -> dict:
        """Get current device status data"""
        return {
            'device_id': self.agent.device_id,
            'device_name': self.agent.device_name,
            'platform': self.agent.platform,
            'is_linked': self.agent.is_linked,
            'registration_code': self.agent.registration_code,
            'enforcement_status': self.agent.current_enforcement_status,
            'network_blocked': self.agent.is_network_blocked,
            'version': self.agent.current_version
        }
    
    def _get_dashboard_template(self) -> str:
        """Get HTML template for the dashboard"""
        return """
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ByeBut - Dashboard Local</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', sans-serif; background: #0a0a0a; color: #fff; }
        .container { max-width: 800px; margin: 0 auto; padding: 20px; }
        .header { display: flex; align-items: center; gap: 15px; margin-bottom: 30px; }
        .logo { width: 50px; height: 50px; background: linear-gradient(135deg, #0d9488, #14b8a6); border-radius: 12px; display: flex; align-items: center; justify-content: center; font-weight: bold; font-size: 18px; }
        .status-card { background: #1a1a1a; border: 1px solid #333; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
        .status-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; }
        .status-item { background: #252525; padding: 15px; border-radius: 8px; }
        .status-label { color: #888; font-size: 12px; margin-bottom: 5px; }
        .status-value { font-size: 18px; font-weight: 600; }
        .status-value.active { color: #10b981; }
        .status-value.inactive { color: #ef4444; }
        .button { background: #0d9488; color: white; border: none; padding: 10px 20px; border-radius: 8px; cursor: pointer; font-weight: 600; transition: background 0.2s; }
        .button:hover { background: #0f766e; }
        .button:disabled { opacity: 0.6; cursor: wait; }
        .button.danger { background: #dc2626; }
        .button.danger:hover { background: #b91c1c; }
        .code-input { width: 100%; margin: 10px 0; padding: 12px; border: 1px solid #444; border-radius: 8px; background: #101010; color: white; font: 700 20px monospace; letter-spacing: 6px; text-align: center; }
        .enrollment-message { min-height: 1.5em; margin-top: 10px; color: #aaa; }
        .enrollment-message.error { color: #fca5a5; }
        .enrollment-message.success { color: #6ee7b7; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">BB</div>
            <div>
                <h1>ByeBut Dashboard Local</h1>
                <p style="color: #888;">Panel de control parental</p>
            </div>
        </div>
        
        <div class="status-card">
            <h2 style="margin-bottom: 15px;">Estado del Dispositivo</h2>
            <div class="status-grid" id="status-grid">
                <div class="status-item">
                    <div class="status-label">Device ID</div>
                    <div class="status-value" id="device-id">Loading...</div>
                </div>
                <div class="status-item">
                    <div class="status-label">Estado</div>
                    <div class="status-value" id="link-status">Loading...</div>
                </div>
                <div class="status-item">
                    <div class="status-label">Enforcement</div>
                    <div class="status-value" id="enforcement-status">Loading...</div>
                </div>
                <div class="status-item">
                    <div class="status-label">Red</div>
                    <div class="status-value" id="network-status">Loading...</div>
                </div>
            </div>
        </div>
        
        <div class="status-card" id="enrollment-card" style="display: none;">
            <h2 style="margin-bottom: 15px;">Vincular con el panel familiar</h2>
            <p style="color: #aaa; margin-bottom: 10px;">Ingresá el código de seis dígitos que generó un adulto en el panel familiar.</p>
            <form id="enrollment-form">
                <label for="manual-code">Código de vinculación</label>
                <input class="code-input" id="manual-code" name="manual_code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
                <button class="button" id="enrollment-submit" type="submit">Vincular dispositivo</button>
            </form>
            <p class="enrollment-message" id="enrollment-message" role="status" aria-live="polite"></p>
        </div>
        
        <div class="status-card" id="actions-card" style="display: none;">
            <h2 style="margin-bottom: 15px;">Acciones</h2>
            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                <button class="button" onclick="blockNetwork()">Bloquear Red</button>
                <button class="button" onclick="unblockNetwork()">Desbloquear Red</button>
                <button class="button danger" onclick="unlinkDevice()">Desvincular Dispositivo</button>
            </div>
        </div>
    </div>
    
    <script>
        async function loadStatus() {
            try {
                const response = await fetch('/api/status');
                const data = await response.json();
                
                document.getElementById('device-id').textContent = data.device_id || 'No registrado';
                document.getElementById('link-status').textContent = data.is_linked ? 'Vinculado' : 'No vinculado';
                document.getElementById('link-status').className = 'status-value ' + (data.is_linked ? 'active' : 'inactive');
                document.getElementById('enforcement-status').textContent = data.enforcement_status;
                document.getElementById('network-status').textContent = data.network_blocked ? 'Bloqueado' : 'Activo';
                document.getElementById('network-status').className = 'status-value ' + (data.network_blocked ? 'inactive' : 'active');
                document.getElementById('enrollment-card').style.display = data.is_linked ? 'none' : 'block';
                document.getElementById('actions-card').style.display = data.is_linked ? 'block' : 'none';
            } catch (error) {
                console.error('Error loading status:', error);
            }
        }

        document.getElementById('enrollment-form').addEventListener('submit', async (event) => {
            event.preventDefault();
            const input = document.getElementById('manual-code');
            const submit = document.getElementById('enrollment-submit');
            const message = document.getElementById('enrollment-message');
            const manualCode = input.value.trim();
            message.className = 'enrollment-message';

            if (!/^[0-9]{6}$/.test(manualCode)) {
                message.textContent = 'El código debe tener exactamente seis dígitos.';
                message.classList.add('error');
                return;
            }

            submit.disabled = true;
            message.textContent = 'Vinculando el dispositivo…';
            try {
                const response = await fetch('/api/enroll', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ manual_code: manualCode })
                });
                const data = await response.json();
                if (!response.ok || !data.success) {
                    throw new Error(data.message || `Error ${response.status}`);
                }

                input.value = '';
                message.textContent = data.message || 'Dispositivo vinculado correctamente.';
                message.classList.add('success');
                await loadStatus();
            } catch (error) {
                message.textContent = error instanceof Error ? error.message : 'No se pudo vincular el dispositivo.';
                message.classList.add('error');
            } finally {
                submit.disabled = false;
            }
        });
        
        async function blockNetwork() {
            if (confirm('¿Estás seguro de bloquear el acceso a red?')) {
                try {
                    const response = await fetch('/api/enforcement', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ action: 'block' })
                    });
                    const data = await response.json();
                    if (data.success) {
                        alert('Red bloqueada exitosamente');
                        loadStatus();
                    } else {
                        alert('Error al bloquear red');
                    }
                } catch (error) {
                    alert('Error: ' + error.message);
                }
            }
        }
        
        async function unblockNetwork() {
            try {
                const response = await fetch('/api/enforcement', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'unblock' })
                });
                const data = await response.json();
                if (data.success) {
                    alert('Red desbloqueada exitosamente');
                    loadStatus();
                } else {
                    alert('Error al desbloquear red');
                }
            } catch (error) {
                alert('Error: ' + error.message);
            }
        }
        
        async function unlinkDevice() {
            if (confirm('¿Estás seguro de desvincular este dispositivo? Esta acción no se puede deshacer.')) {
                try {
                    const response = await fetch('/api/unlink', { method: 'POST' });
                    const data = await response.json();
                    if (data.success) {
                        alert('Dispositivo desvinculado exitosamente');
                        loadStatus();
                    } else {
                        alert('Error al desvincular dispositivo');
                    }
                } catch (error) {
                    alert('Error: ' + error.message);
                }
            }
        }
        
        // Load status on page load and refresh every 5 seconds
        loadStatus();
        setInterval(loadStatus, 5000);
    </script>
</body>
</html>
        """
    
    def start(self) -> bool:
        """Start the local web server"""
        try:
            if self.running:
                logger.warning("Local web server is already running")
                return True
            
            logger.info(f"Starting local web server on port {self.port}")
            self.running = True
            
            # Run Flask app in separate thread
            self.server_thread = threading.Thread(
                target=lambda: self.app.run(
                    host='127.0.0.1',
                    port=self.port,
                    debug=False,
                    use_reloader=False
                ),
                daemon=True
            )
            self.server_thread.start()
            
            logger.info(f"Local web server started successfully on http://127.0.0.1:{self.port}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to start local web server: {e}")
            return False
    
    def stop(self) -> bool:
        """Stop the local web server"""
        try:
            if not self.running:
                return True
            
            logger.info("Stopping local web server")
            self.running = False
            
            # Flask doesn't have a clean shutdown mechanism
            # The thread will die when the main process exits
            if self.server_thread:
                # This is a simplified shutdown
                pass
            
            logger.info("Local web server stopped")
            return True
            
        except Exception as e:
            logger.error(f"Failed to stop local web server: {e}")
            return False


class LocalUI:
    """
    Combined local UI including tray icon and web server.
    """
    
    def __init__(self, agent):
        self.agent = agent
        self.tray_icon = None
        self.local_server = None
    
    def start(self) -> bool:
        """Start both tray icon and local server"""
        try:
            # Start tray icon
            self.tray_icon = TrayIcon(self.agent)
            self.tray_icon.local_server = None  # Will be set after server starts
            if not self.tray_icon.start():
                logger.error("Failed to start tray icon")
                return False
            
            # Start local web server
            self.local_server = LocalWebServer(self.agent)
            if not self.local_server.start():
                logger.error("Failed to start local web server")
                return False
            
            # Link server to tray icon
            self.tray_icon.local_server = self.local_server
            
            logger.info("Local UI started successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to start local UI: {e}")
            return False
    
    def stop(self) -> bool:
        """Stop both tray icon and local server"""
        try:
            if self.tray_icon:
                self.tray_icon.stop()
            
            if self.local_server:
                self.local_server.stop()
            
            logger.info("Local UI stopped successfully")
            return True
            
        except Exception as e:
            logger.error(f"Failed to stop local UI: {e}")
            return False