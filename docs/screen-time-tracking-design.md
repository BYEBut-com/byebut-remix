# Diseño del Sistema de Screen Time Tracking - ByeBut MVP Familiar

## Arquitectura General

### Enfoque: Device Agent Reporting + Backend Aggregation

**Razón**: El device agent ya está en el dispositivo del menor, puede reportar tiempo de uso activo. El backend agrega los datos y los expone vía API.

### Componentes

1. **Device Agent** (Python/Node.js)
   - Monitorea actividad del usuario (mouse/keyboard events)
   - Reporta períodos de inactividad
   - Envía heartbeats con screen time acumulado
   - Detecta cambios de aplicación (opcional en MVP)

2. **Backend API** (Node.js - ya existe)
   - Nuevos endpoints para screen time data
   - Almacenamiento de períodos de uso
   - Agregación por día/hora
   - Endpoints de consulta para dashboard

3. **FamilyDashboard** (React - ya existe)
   - Muestra screen time real desde backend
   - Gráficos de uso diario
   - Comparación con límites configurados

## Protocolo de Comunicación

### Heartbeat con Screen Time

```
POST /api/child-devices/{device_id}/heartbeat
Headers: {
  Authorization: Bearer {device_token}
}
Body: {
  status: 'online' | 'offline',
  timestamp: timestamp,
  screen_time_minutes: number, // Tiempo activo desde último heartbeat
  active_window: string | null, // Título de ventana activa (opcional)
}
Response: {
  success: boolean,
  last_heartbeat_at: timestamp,
  screen_time_today: number // Total acumulado hoy
}
```

### Consulta de Screen Time

```
GET /api/child-devices/{device_id}/screen-time?date={YYYY-MM-DD}
Headers: {
  Authorization: Bearer {parent_token}
}
Response: {
  device_id: string,
  date: string,
  total_minutes: number,
  sessions: [
    {
      start_time: timestamp,
      end_time: timestamp,
      duration_minutes: number,
      active_window: string | null
    }
  ]
}
```

## Esquema de Base de Datos

### Tabla: screen_time_sessions

```sql
CREATE TABLE screen_time_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    
    -- Session data
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INTEGER NOT NULL,
    
    -- Optional: active window/app
    active_window VARCHAR(255),
    app_name VARCHAR(100),
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT duration_positive CHECK (duration_minutes > 0)
);

CREATE INDEX idx_screen_time_sessions_device ON screen_time_sessions(child_device_id);
CREATE INDEX idx_screen_time_sessions_date ON screen_time_sessions(start_time DESC);
CREATE INDEX idx_screen_time_sessions_device_date ON screen_time_sessions(child_device_id, start_time DESC);
```

### Tabla: screen_time_daily_summary (opcional, para agregación)

```sql
CREATE TABLE screen_time_daily_summary (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    child_device_id UUID NOT NULL REFERENCES child_devices(id) ON DELETE CASCADE,
    
    -- Date
    date DATE NOT NULL,
    
    -- Aggregated data
    total_minutes INTEGER NOT NULL DEFAULT 0,
    session_count INTEGER NOT NULL DEFAULT 0,
    
    -- Limits
    daily_limit_minutes INTEGER,
    limit_exceeded BOOLEAN DEFAULT FALSE,
    
    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(child_device_id, date)
);

CREATE INDEX idx_screen_time_daily_summary_device_date ON screen_time_daily_summary(child_device_id, date DESC);
```

## Implementación en Device Agent

### Detección de Actividad

```python
import time
import platform as sys_platform

class ActivityMonitor:
    def __init__(self, idle_timeout_seconds=60):
        self.idle_timeout = idle_timeout_seconds
        self.last_active_time = time.time()
        self.current_session_start = time.time()
        self.current_session_minutes = 0
    
    def update_activity(self):
        """Update last activity timestamp"""
        self.last_active_time = time.time()
    
    def is_idle(self):
        """Check if device is idle"""
        return (time.time() - self.last_active_time) > self.idle_timeout
    
    def get_session_minutes(self):
        """Get minutes in current session"""
        if self.is_idle():
            return 0
        return int((time.time() - self.current_session_start) / 60)
    
    def start_new_session(self):
        """Start a new session"""
        self.current_session_start = time.time()
        self.current_session_minutes = 0
```

### Integración con Heartbeat

```python
def send_heartbeat_with_screen_time(self):
    """Send heartbeat with screen time data"""
    session_minutes = self.activity_monitor.get_session_minutes()
    
    url = f"{self.backend_url}/api/child-devices/{self.device_id}/heartbeat"
    headers = {'Authorization': f'Bearer {self.device_token}'}
    payload = {
        'status': 'online',
        'timestamp': datetime.utcnow().isoformat(),
        'screen_time_minutes': session_minutes,
        'active_window': self.get_active_window()  # Opcional
    }
    
    response = requests.post(url, json=payload, headers=headers, timeout=10)
    
    if response.ok:
        # Reset session if successful
        if session_minutes > 0:
            self.activity_monitor.start_new_session()
    
    return response
```

### Detección de Ventana Activa (Windows)

```python
import ctypes

def get_active_window(self):
    """Get active window title (Windows only)"""
    if self.platform != 'windows':
        return None
    
    try:
        hwnd = ctypes.windll.user32.GetForegroundWindow()
        length = ctypes.windll.user32.GetWindowTextLengthW(hwnd)
        buf = ctypes.create_unicode_buffer(length + 1)
        ctypes.windll.user32.GetWindowTextW(hwnd, buf, length + 1)
        return buf.value if buf.value else None
    except:
        return None
```

## MVP - Alcance Inicial

**Incluye**:
- Detección de actividad básica (mouse/keyboard events)
- Heartbeats con screen time acumulado
- Almacenamiento de sesiones en backend
- Agregación diaria simple
- Display de screen time real en dashboard

**No incluye en MVP**:
- Detección de aplicaciones específicas
- Categorización de apps (juegos, redes sociales, etc.)
- Gráficos detallados por aplicación
- Alertas en tiempo real
- Integración con límites de tiempo configurables (solo display)

## Próximos Pasos

1. Crear migración SQL para screen_time_sessions
2. Implementar endpoints de backend para screen time
3. Integrar activity monitor en device agent
4. Actualizar heartbeat para incluir screen time
5. Actualizar FamilyDashboard para mostrar datos reales
6. Testing E2E de screen time tracking
