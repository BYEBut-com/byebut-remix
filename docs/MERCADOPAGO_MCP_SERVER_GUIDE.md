# Guía de Configuración Mercado Pago MCP Server

## 📋 ¿Qué es MCP Server de Mercado Pago?

MCP (Model Context Protocol) Server de Mercado Pago es una herramienta que permite a agentes de IA acceder a la documentación y funcionalidades de Mercado Pago de manera estructurada y programática.

### Beneficios para ByeBut

1. **Acceso a Documentación**: Consulta automatizada de documentación técnica
2. **Asistencia en Desarrollo**: Ayuda para integración y troubleshooting
3. **Consultas en Tiempo Real**: Respuestas inmediatas sobre API y features
4. **Mejor Integración**: Herramientas específicas para desarrollo

## 🔧 Configuración en Windsurf

### Método 1: MCP Store (Recomendado)

1. **Acceder a MCP Store:**
   - Abre Windsurf Editor
   - Ve al menú superior derecho
   - Selecciona "MCP Store"

2. **Buscar Mercado Pago:**
   - En el buscador, escribe "MercadoPago"
   - Encuentra "Mercado Pago MCP Server"
   - Haz clic en "Install"

3. **Configurar Access Token:**
   - En la ventana emergente, ingresa el Access Token:
   ```
   APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460
   ```
   - Guarda la configuración

4. **Verificar:**
   - Deberías ver "Mercado Pago MCP Server" como "Enabled"
   - Si no está habilitado, haz clic en "Refresh"

### Método 2: Configuración Manual (Ya Implementado ✅)

El archivo `.codeium/mcp_config.json` ya está configurado con:

```json
{
  "mcpServers": {
    "supabase": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://mcp.supabase.com/mcp?project_ref=bcnlkieshcjseyyqnrwx&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching"
      ]
    },
    "mercadopago-mcp-server": {
      "serverUrl": "https://mcp.mercadopago.com/mcp",
      "headers": {
        "Authorization": "Bearer APP_USR-5967945047782307-060915-7a5c1c35020a7a9508d4bede49b50335-3427916460"
      }
    }
  }
}
```

### Verificación de Conexión

1. **Reiniciar Windsurf** para cargar la nueva configuración
2. **Verificar en configuraciones** que MCP esté disponible
3. **Probar conexión** con un prompt al asistente

## 🧪 Prueba de Conexión

### Prompt de Prueba

Para verificar que el MCP Server está funcionando correctamente, ejecuta este prompt en el asistente:

```
Busca en la documentación de Mercado Pago cómo integrar Checkout Pro con Orders API
```

### Respuesta Esperada

El asistente debería:
- Acceder a la documentación vía MCP Server
- Proporcionar información específica sobre Checkout Pro
- Incluir detalles sobre Orders API
- Dar ejemplos de implementación

## 🛠️ Tools Disponibles

El MCP Server de Mercado Pago proporciona las siguientes tools:

### Documentation Tools
- `search-documentation`: Búsqueda en documentación técnica
- `get-specific-doc`: Acceso a documentación específica
- `list-available-docs`: Listado de documentación disponible

### Application Management (vía OAuth)
- `application_list`: Listar aplicaciones (requiere OAuth)
- `create_application`: Crear nuevas aplicaciones (requiere OAuth)
- `get_credentials`: Obtener credenciales (requiere OAuth)

### Development Tools
- `get-api-status`: Estado de APIs de Mercado Pago
- `test-endpoint`: Prueba de endpoints específicos
- `validate-webhook`: Validación de configuración de webhooks

## ⚠️ Limitaciones Importantes

### Credenciales vs OAuth

**Configuración Actual (Credenciales):**
- ✅ Access Token configurado
- ✅ Documentación tools disponibles
- ❌ Application management tools no disponibles
- ❌ Requiere OAuth para funciones de gestión

**Si necesitas OAuth:**
- Configurar flujo OAuth en aplicación Mercado Pago
- Usar PKCE para mayor seguridad
- Reconfigurar MCP con OAuth tokens

## 📚 Casos de Uso para ByeBut

### 1. Desarrollo Continuo
```
"¿Cómo manejo webhooks de Card Updater en Mercado Pago?"
```

### 2. Troubleshooting
```
"Mi orden creada con Orders API está stuck en estado 'in_process', ¿qué hago?"
```

### 3. Nuevas Features
```
"¿Qué nuevas features hay para suscripciones recurrentes en Mercado Pago?"
```

### 4. Best Practices
```
"¿Cuál es la mejor práctica para manejar errores de pago en Orders API?"
```

## 🔍 Troubleshooting

### MCP No Aparece Disponible

**Soluciones:**
1. **Recargar configuración:** Haz clic en ícono de actualización
2. **Verificar token:** Confirma que el Access Token sea correcto
3. **Reiniciar Windsurf:** Cierra y abre el editor nuevamente
4. **Verificar formato:** Confirma formato JSON en mcp_config.json

### Error de Autenticación

**Causas probables:**
- Access Token inválido o expirado
- Token de prueba vs producción incorrecto
- Formato de Authorization header incorrecto

**Solución:**
- Verificar token en panel de Mercado Pago
- Usar token correcto (prueba vs producción)
- Confirmar formato: `Bearer <ACCESS_TOKEN>`

### Tools No Responden

**Verificaciones:**
1. Conexión a internet estable
2. MCP Server de Mercado Pago operativo
3. Access Token válido
4. Windsurf MCP funcional

## 🚀 Integración con Flujo de Desarrollo ByeBut

### Flujo de Desarrollo con MCP

1. **Consulta rápida:** Usar MCP para documentación específica
2. **Implementación:** Aplicar conocimiento al código
3. **Validación:** Probar con accounts de prueba
4. **Iteración:** Refinar basado en feedback

### Ejemplo Práctico

**Problema:** Necesito implementar reembolso parcial en Orders API

**Sin MCP:**
- Buscar manualmente en documentación
- Navegar múltiples páginas
- Perder tiempo en búsqueda

**Con MCP:**
```
"¿Cómo implemento reembolso parcial con Orders API en Mercado Pago?"
```
- Respuesta inmediata con código de ejemplo
- Referencias específicas a documentación
- Best practices incluidas

## 📋 Documentación MCP Server

### Recursos Oficiales
- [MCP Server Overview](https://www.mercadopago.com.uy/developers/es/docs/mcp-server/overview)
- [Available Tools](https://www.mercadopago.com.uy/developers/es/docs/mcp-server/tools)
- [Use Cases](https://www.mercadopago.com.uy/developers/es/docs/mcp-server/use-cases)
- [Troubleshooting](https://www.mercadopago.com.uy/developers/es/docs/mcp-server/mcp-server-troubleshooting)

### Configuración Windsurf
- [Windsurf MCP Documentation](https://docs.windsurf.ai/mcp)
- [MCP Store Guide](https://docs.windsurf.ai/mcp-store)

## ✅ Checklist de Configuración

### Configuración Manual (Completado ✅)
- [x] Archivo mcp_config.json actualizado
- [x] Access Token configurado correctamente
- [x] URL de MCP Server correcta
- [x] Formato JSON válido
- [x] Coexistencia con Supabase MCP

### Verificación (Pendiente)
- [ ] Reiniciar Windsurf Editor
- [ ] Verificar MCP disponible en configuraciones
- [ ] Probar conexión con prompt de prueba
- [ ] Validar tools funcionan correctamente
- [ ] Integrar en flujo de desarrollo

### Optimización (Opcional)
- [ ] Configurar OAuth para funciones avanzadas
- [ ] Crear shortcuts para consultas frecuentes
- [ ] Documentar prompts útiles para equipo
- [ ] Establecer best practices de uso

## 🎯 Próximos Pasos

1. **Reiniciar Windsurf** para cargar configuración MCP
2. **Probar conexión** con prompt de documentación
3. **Integrar en desarrollo** para consultas rápidas
4. **Documentar prompts útiles** para el equipo
5. **Considerar OAuth** si necesitas gestión de aplicaciones

El MCP Server de Mercado Pago está configurado y listo para mejorar significativamente el flujo de desarrollo de ByeBut, proporcionando acceso instantáneo a documentación técnica y herramientas de desarrollo especializadas.