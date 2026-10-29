# 🔐 SECURITY_KEY_ROTATION.md

## Procedimiento de Rotación de Claves de API - ByeBut Remix

**Última actualización:** 4 de Agosto, 2026  
**Clasificación:** CONFIDENCIAL - Solo para Operaciones de Seguridad  
**Responsable:** DevOps + Security Lead

---

## 📋 Tabla de Contenidos

1. [Visión General](#visión-general)
2. [Claves Críticas a Rotar](#claves-críticas-a-rotar)
3. [Procedimiento General](#procedimiento-general)
4. [Rotación por Proveedor](#rotación-por-proveedor)
5. [Monitoreo Post-Rotación](#monitoreo-post-rotación)
6. [Plan de Emergencia](#plan-de-emergencia)
7. [Checklist](#checklist)

---

## 1. Visión General

### ¿Por qué rotar claves?

- **Compliance:** GDPR, COPPA, PCI-DSS requieren rotación periódica
- **Seguridad:** Reduce riesgo si una clave es comprometida
- **Auditoría:** Rastrear acceso por período de clave
- **Least Privilege:** Limitar exposición de claves antiguas

### Política de Rotación ByeBut

| Tipo de Clave                           | Frecuencia                  | Nota                            |
| --------------------------------------- | --------------------------- | ------------------------------- |
| **Supabase Secret Key**                 | Cada 90 días                | Crítica - acceso total a BD     |
| **Supabase Anon Key**                   | Cada 180 días               | Menos crítica - acceso limitado |
| **MercadoPago Access Token**            | Cada 90 días                | Crítica - pagos                 |
| **SendGrid API Key**                    | Cada 180 días               | Media - emails                  |
| **Ed25519 Device Agent Keys**           | Anualmente o por compromise | Crítica - firmware signing      |
| **ClimateTrade/Gold Standard API Keys** | Cada 180 días               | Media - carbon registry         |
| **AWS Secrets Manager Master Key**      | Cada 90 días                | Crítica - key vault             |

---

## 2. Claves Críticas a Rotar

### 2.1 Supabase

**Variables de entorno:**

```
SUPABASE_URL
SUPABASE_ANON_KEY          # Reemplazar cada 180 días
SUPABASE_SECRET_KEY        # Reemplazar cada 90 días
SUPABASE_POSTGRES_PASSWORD # NO rotar en producción sin downtime
```

**Dónde se usan:**

- Backend: `server/services/supabaseClient.ts`
- Frontend: `src/lib/supabaseClient.ts`
- Device Agent: `device-agent/config.py`

**Impacto si se compromete:**

- 🔴 CRÍTICO: Acceso total a base de datos de usuarios
- Exposición de datos personales de menores
- Capacidad de modificar datos arbitrarios

---

### 2.2 MercadoPago

**Variables de entorno:**

```
MERCADOPAGO_ACCESS_TOKEN   # Reemplazar cada 90 días
MERCADOPAGO_PUBLIC_KEY     # Reemplazar cada 180 días
MERCADOPAGO_SELLER_ID      # NO es sensible, info pública
```

**Dónde se usan:**

- Backend: `server/services/mercadoPago.ts`
- API Routes: `server/routes/payments.ts`

**Impacto si se compromete:**

- 🔴 CRÍTICO: Acceso a pagos, transacciones, reembolsos
- Robo de fondos
- Fraude de suscripciones

---

### 2.3 SendGrid

**Variables de entorno:**

```
SENDGRID_API_KEY           # Reemplazar cada 180 días
SENDGRID_FROM_EMAIL        # NO rotar, es configuración
```

**Dónde se usan:**

- Backend: `server/services/consentService.ts`
- Verificación parental: `server/routes/consent.ts`

**Impacto si se compromete:**

- 🟠 ALTO: Envío de emails en nombre de ByeBut
- Phishing, spoofing
- Violación de consentimiento parental

---

### 2.4 Device Agent (Ed25519)

**Archivos:**

```
private_key.hex             # Guardar en AWS Secrets Manager
public_key.hex              # Embebida en cada agent binary
```

**Dónde se usan:**

- Device Agent: `device-agent/auto_updater.py`
- Server de releases: Script de firma

**Impacto si se compromete:**

- 🔴 CRÍTICO: Ejecución de código arbitrario en dispositivos de menores
- Malware injection
- Pérdida de confianza

---

### 2.5 Cloud Keys

**Variables de entorno:**

```
AWS_ACCESS_KEY_ID          # Reemplazar cada 90 días
AWS_SECRET_ACCESS_KEY      # Reemplazar cada 90 días
```

**Dónde se usan:**

- Secrets Manager
- S3 backups
- CloudWatch logs

**Impacto si se compromete:**

- 🔴 CRÍTICO: Acceso a toda infraestructura
- Robo de data
- Denial of service

---

## 3. Procedimiento General

### 3.1 Pre-Rotación (24 horas antes)

```bash
# 1. Crear backup
BACKUP_TIMESTAMP=$(date +%Y%m%d_%H%M%S)
echo "SUPABASE_SECRET_KEY=${SUPABASE_SECRET_KEY}" > backup_${BACKUP_TIMESTAMP}.env
echo "MERCADOPAGO_ACCESS_TOKEN=${MERCADOPAGO_ACCESS_TOKEN}" >> backup_${BACKUP_TIMESTAMP}.env
# ... otras keys

# 2. Guardar backup en lugar seguro
aws s3 cp backup_${BACKUP_TIMESTAMP}.env s3://byebut-backups/key-backups/ \
  --sse AES256 \
  --metadata "backup_type=pre_rotation,rotation_date=$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# 3. Notificar al equipo
echo "🔐 Key rotation scheduled for $(date -d 'tomorrow' +%Y-%m-%d %H:%M UTC)"
```

### 3.2 Generar Nueva Clave

**Para cada proveedor:**

1. Ir al dashboard del proveedor
2. Generar nueva clave (NO eliminar antigua aún)
3. Copiar nueva clave a lugar seguro
4. Guardar en AWS Secrets Manager

```bash
# Ejemplo: Supabase
aws secretsmanager update-secret \
  --secret-id byebut/supabase/secret-key \
  --secret-string "YOUR_NEW_SECRET_KEY" \
  --metadata "rotation_date=$(date -u +%Y-%m-%dT%H:%M:%SZ),version=v2,old_key_revoked_at=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
```

### 3.3 Actualizar en Producción

**Opción A: Zero-Downtime (Recomendado)**

```bash
# 1. Actualizar solo en staging primero
kubectl set env deployment/byebut-staging \
  -n staging \
  SUPABASE_SECRET_KEY="NEW_KEY"

# 2. Esperar 5 minutos, verificar logs
sleep 300
kubectl logs -n staging -l app=byebut-staging | tail -20

# 3. Actualizar en producción con rolling update
kubectl set env deployment/byebut-api \
  -n production \
  SUPABASE_SECRET_KEY="NEW_KEY" \
  --record

# 4. Monitorear el rollout
kubectl rollout status deployment/byebut-api -n production

# 5. Esperar 10 minutos antes de eliminar clave antigua
sleep 600
```

**Opción B: Scheduled Downtime (Si es necesario)**

```bash
# 1. Programar cambio en ventana de bajo tráfico (3 AM UTC)
at now + 4 hours << 'EOF'
# Actualizar todas las keys simultáneamente
export SUPABASE_SECRET_KEY="NEW_KEY"
export MERCADOPAGO_ACCESS_TOKEN="NEW_TOKEN"
# ... otras keys

# Reiniciar servicios
systemctl restart byebut-remix
systemctl restart byebut-scheduler

# Verificar estado
systemctl status byebut-remix
EOF
```

### 3.4 Validar

```bash
# 1. Verificar conectividad a Supabase
curl -X GET "https://your-project.supabase.co/rest/v1/health" \
  -H "Authorization: Bearer ${NEW_SECRET_KEY}"

# 2. Verificar MercadoPago
curl -X GET "https://api.mercadopago.com/v1/account/information" \
  -H "Authorization: Bearer ${NEW_MERCADOPAGO_TOKEN}"

# 3. Verificar logs de error
kubectl logs -n production -l app=byebut-api --tail=100 | grep -i error

# 4. Verificar transacciones recientes
kubectl exec -it deployment/byebut-api -n production -- \
  npm run db:check-health
```

### 3.5 Post-Rotación

```bash
# 1. Confirmar que nueva clave está funcionando (30 minutos después)
# Ver dashboard de monitoreo para métricas normales

# 2. Eliminar clave antigua en el proveedor
# IMPORTANTE: Esperar mínimo 30 minutos antes de hacer esto

# 3. Registrar en audit log
aws secretsmanager put-resource-policy \
  --secret-id byebut/supabase/secret-key \
  --resource-policy file://policy.json \
  --operation CreateSecret,UpdateSecret,DeleteSecret

# 4. Notificar completación
echo "✅ Key rotation completed at $(date -u +%Y-%m-%dT%H:%M:%SZ)" | \
  tee -a /var/log/security-events.log
```

---

## 4. Rotación por Proveedor

### 4.1 Supabase

```bash
# ┌─────────────────────────────────────────────────────────┐
# │ SUPABASE API KEY ROTATION                               │
# └─────────────────────────────────────────────────────────┘

# PASO 1: Generar nueva clave en dashboard.supabase.com
# - Project > Settings > API > Regenerate Secret Key
# - O via CLI: supabase projects api-keys --project-id <project_id>

# PASO 2: Obtener nueva clave
NEW_SECRET=$(supabase projects api-keys --project-id $PROJECT_ID | jq '.secret_key')

# PASO 3: Guardar en AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id byebut/supabase/secret-key \
  --secret-string "${NEW_SECRET}"

# PASO 4: Actualizar variables en backend
# .env.production: SUPABASE_SECRET_KEY=<new_value>
# .env.staging: SUPABASE_SECRET_KEY=<new_value>

# PASO 5: Redeploy aplicación
git commit -m "chore: rotate supabase secret key (scheduled)"
git push origin main
# → GitHub Actions dispara CI/CD

# PASO 6: Validar en Supabase
supabase status --project-id $PROJECT_ID

# PASO 7: Eliminar clave antigua en Supabase (después de 30 min)
supabase projects api-keys --project-id $PROJECT_ID --delete <old_key_id>
```

### 4.2 MercadoPago

```bash
# ┌─────────────────────────────────────────────────────────┐
# │ MERCADOPAGO TOKEN ROTATION                              │
# └─────────────────────────────────────────────────────────┘

# PASO 1: Ir a https://www.mercadopago.com/settings/account/credentials
# - Login con credenciales de ByeBut
# - Sección "Access Token"
# - Click en "Regenerar"

# PASO 2: Copiar nuevo token
# ⚠️  IMPORTANTE: MercadoPago muestra el token UNA SOLA VEZ
# Si se cierra la ventana, regenerar de nuevo

# PASO 3: Guardar en AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id byebut/mercadopago/access-token \
  --secret-string "NEW_MP_TOKEN_HERE"

# PASO 4: Actualizar en .env.production
# MERCADOPAGO_ACCESS_TOKEN=<new_token>

# PASO 5: Redeploy
git commit -m "chore: rotate mercadopago access token"
git push origin main

# PASO 6: Validar integridad de suscripciones
curl -X GET "https://api.mercadopago.com/v1/account/information" \
  -H "Authorization: Bearer NEW_MP_TOKEN_HERE" \
  -H "Content-Type: application/json"

# PASO 7: Verificar webhooks están siendo recibidos
# Monitorear: server/routes/payments.ts - webhook handler

# PASO 8: NO mantener múltiples tokens (seguridad)
# MercadoPago solo permite 1 token activo a la vez
```

### 4.3 SendGrid

```bash
# ┌─────────────────────────────────────────────────────────┐
# │ SENDGRID API KEY ROTATION                               │
# └─────────────────────────────────────────────────────────┘

# PASO 1: Ir a https://app.sendgrid.com/settings/api_keys
# - Click "Create API Key"
# - Seleccionar permiso: "Mail Send"
# - Nombre: "ByeBut Production v2" (con timestamp)

# PASO 2: Copiar nueva clave inmediatamente

# PASO 3: Guardar en AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id byebut/sendgrid/api-key \
  --secret-string "[REDACTED_SENDGRID_API_KEY]"

# PASO 4: Actualizar en .env.production
# SENDGRID_API_KEY=[REDACTED_SENDGRID_API_KEY]

# PASO 5: Redeploy
git commit -m "chore: rotate sendgrid api key"
git push origin main

# PASO 6: Probar envío de email
npm run test:email-verification

# PASO 7: Eliminar clave antigua en SendGrid
# Volver a API Keys page, click "Delete" en clave antigua
# ⚠️  Esperar mínimo 10 minutos después de redeploy

# PASO 8: Verificar logs de SendGrid
# Dashboard > Mail Activity > Filtrar por fecha de rotación
```

### 4.4 Device Agent (Ed25519)

```bash
# ┌─────────────────────────────────────────────────────────┐
# │ DEVICE AGENT ED25519 KEY ROTATION                       │
# └─────────────────────────────────────────────────────────┘

# ⚠️  CRÍTICA: Rotación de keys de firma requiere despliegue
# de nueva versión de agent a todos los dispositivos

# PASO 1: Generar nuevo par de claves
cd device-agent
python3 generate_ed25519_keys.py

# Salida:
# Private Key (hex): <hex_string>
# Public Key (hex): <pub_hex_string>

# PASO 2: Guardar clave privada en AWS Secrets Manager
aws secretsmanager create-secret \
  --name byebut/device-agent/signing-key-v2 \
  --secret-string file://private_key.hex \
  --tags Key=purpose,Value=firmware_signing Key=version,Value=v2

# PASO 3: Actualizar clave pública en código
# device-agent/auto_updater.py
# device-agent/update_checker.py
# Reemplazar PUBLIC_KEY_HEX con nuevo valor

# PASO 4: Compilar nuevo agent con clave pública
python3 device-agent/sign_release.py agent_update_2.5.0.exe \
  --private-key-file <from_aws_secrets> \
  --version 2.5.0

# PASO 5: Firmar agent binary con clave VIEJA (para compatibilidad)
# Esto permite que agentes v2.4.0 acepten actualización a v2.5.0

# PASO 6: Distribuir nuevo agent
# - Subirlo a: https://releases.byebut.com/agent_2.5.0.exe
# - Actualizar manifest con:
#   * version: 2.5.0
#   * signature: <signature>
#   * checksum: <sha256>
#   * public_key: <new_public_key_hex>

# PASO 7: Monitorear adopción
# Ver dashboard de versiones de agent
# Esperar 90%+ de adopción antes de deprecar versión anterior

# PASO 8: Deprecar clave antigua
# En AWS Secrets Manager:
# byebut/device-agent/signing-key-v1 → Marcar como deprecated

# PASO 9: Destruir clave privada antigua localmente
rm -P private_key_old.hex 2>/dev/null || true
```

### 4.5 AWS Credentials

```bash
# ┌─────────────────────────────────────────────────────────┐
# │ AWS ACCESS KEY ROTATION                                 │
# └─────────────────────────────────────────────────────────┘

# PASO 1: Crear nueva clave de acceso
aws iam create-access-key --user-name byebut-service-account

# Output:
# {
#   "AccessKeyId": "AKIA...",
#   "SecretAccessKey": "..."
# }

# PASO 2: Guardar nueva clave en AWS Secrets Manager
aws secretsmanager update-secret \
  --secret-id byebut/aws/access-key \
  --secret-string '{
    "access_key_id": "AKIA...",
    "secret_access_key": "...",
    "region": "us-east-1"
  }'

# PASO 3: Actualizar en ~/.aws/credentials (local) o env vars
export AWS_ACCESS_KEY_ID=AKIA...
export AWS_SECRET_ACCESS_KEY=...

# PASO 4: Probar acceso
aws s3 ls s3://byebut-backups/

# PASO 5: Actualizar en CI/CD
# GitHub Actions: Settings > Secrets and variables > Actions
# Actualizar: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY

# PASO 6: Desactivar clave antigua
aws iam deactivate-access-key --access-key-id AKIA_OLD_KEY --user-name byebut-service-account

# PASO 7: Esperar 24 horas de validación

# PASO 8: Eliminar clave antigua
aws iam delete-access-key --access-key-id AKIA_OLD_KEY --user-name byebut-service-account

# PASO 9: Verificar en audit logs
aws cloudtrail lookup-events --lookup-attributes AttributeKey=EventName,AttributeValue=DeleteAccessKey
```

---

## 5. Monitoreo Post-Rotación

### 5.1 Dashboard de Monitoreo

```bash
# Crear script de validación post-rotación
cat > /usr/local/bin/validate-key-rotation.sh << 'EOF'
#!/bin/bash

echo "🔍 Validando rotación de claves..."

# 1. Supabase
SUPA_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  "https://your-project.supabase.co/rest/v1/health" \
  -H "Authorization: Bearer ${SUPABASE_SECRET_KEY}")
echo "Supabase: ${SUPA_STATUS} (esperado: 200)"

# 2. MercadoPago
MP_STATUS=$(curl -s -o /dev/null -w "%{http_code}" \
  "https://api.mercadopago.com/v1/account/information" \
  -H "Authorization: Bearer ${MERCADOPAGO_ACCESS_TOKEN}")
echo "MercadoPago: ${MP_STATUS} (esperado: 200)"

# 3. SendGrid
SG_STATUS=$(curl -s -X GET "https://api.sendgrid.com/v3/mail/validate" \
  -H "Authorization: Bearer ${SENDGRID_API_KEY}" \
  -H "Content-Type: application/json" \
  -d '{"email": "test@byebut.com"}' \
  -o /dev/null -w "%{http_code}")
echo "SendGrid: ${SG_STATUS} (esperado: 200)"

# 4. Verificar logs de error
ERRORS=$(kubectl logs -n production --tail=1000 -l app=byebut-api | grep -i "unauthorized\|403\|401" | wc -l)
echo "Errores de autenticación en logs: ${ERRORS} (esperado: 0)"

if [ $SUPA_STATUS -eq 200 ] && [ $MP_STATUS -eq 200 ] && [ $SG_STATUS -eq 200 ] && [ $ERRORS -eq 0 ]; then
  echo "✅ Todas las claves están funcionando correctamente"
  exit 0
else
  echo "❌ Problemas detectados"
  exit 1
fi
EOF

chmod +x /usr/local/bin/validate-key-rotation.sh

# Ejecutar validación
validate-key-rotation.sh
```

### 5.2 Alertas

```yaml
# prometheus-rules.yaml
groups:
  - name: security_alerts
    rules:
      - alert: KeyRotationFailed
        expr: |
          increase(api_auth_failures_total[5m]) > 10
        for: 5m
        annotations:
          summary: 'Posible fallo en rotación de claves'

      - alert: UnauthorizedAPIAccess
        expr: |
          rate(http_requests_total{status="401"}[5m]) > 1
        for: 2m
        annotations:
          summary: 'Múltiples errores 401 detectados'
```

---

## 6. Plan de Emergencia

### 6.1 Si una clave es comprometida

```bash
# IMMEDIATE (0-5 minutos):
# 1. REVOKE LA CLAVE INMEDIATAMENTE en el proveedor
aws secretsmanager put-resource-policy \
  --secret-id byebut/supabase/secret-key \
  --resource-policy '{"Statement": [{"Effect": "Deny", "Principal": "*", "Action": "*"}]}'

# 2. Activar protocolo de incident
# - Notificar a Seguridad, DevOps, Product
# - Crear incident ticket #urgente

# SHORT-TERM (5-30 minutos):
# 3. Generar nueva clave
# 4. Actualizar en todos los servicios
# 5. Redeploy inmediato

# MEDIUM-TERM (1-4 horas):
# 6. Realizar audit de acceso con clave comprometida
# - Qué datos fueron accedidos
# - Quién tuvo acceso
# - Cuándo fue comprometida

# LONG-TERM (24+ horas):
# 7. Investigación de seguridad
# 8. Implementar mejoras preventivas
# 9. Comunicar a afectados si aplica
```

### 6.2 Rollback

```bash
# Si nueva clave causa problemas:

# 1. Identificar la clave problemática
kubectl describe pods -n production | grep SUPABASE_SECRET_KEY

# 2. Restaurar clave anterior
aws secretsmanager get-secret-value \
  --secret-id byebut/supabase/secret-key-backup-2026-08-04 \
  | jq -r '.SecretString' > /tmp/old_key

# 3. Revertir en producción
kubectl set env deployment/byebut-api \
  -n production \
  SUPABASE_SECRET_KEY=$(cat /tmp/old_key)

# 4. Rollout status
kubectl rollout status deployment/byebut-api -n production

# 5. Diagnosticar problema
kubectl logs -n production -l app=byebut-api --tail=100
```

---

## 7. Checklist

### Pre-Rotación

- [ ] Backup de claves actuales realizadas
- [ ] Backup guardado en lugar seguro (encriptado)
- [ ] Equipo notificado (24 horas de aviso)
- [ ] Ventana de mantenimiento programada (si aplica)
- [ ] Rollback plan revisado
- [ ] Monitoreo activado

### Durante Rotación

- [ ] Nueva clave generada (NO eliminada la antigua)
- [ ] Nueva clave guardada en AWS Secrets Manager
- [ ] Actualizada en .env.production
- [ ] Redeploy completado (staging primero)
- [ ] Validación exitosa en staging (15 minutos)
- [ ] Redeploy en producción
- [ ] Monitoreo activo de logs

### Post-Rotación (30 minutos después)

- [ ] Nueva clave funciona en producción
- [ ] Cero errores 401/403 en logs
- [ ] Transacciones de pago funcionan
- [ ] Emails se envían correctamente
- [ ] Device agents actualizados correctamente

### Finalización (24 horas después)

- [ ] Clave antigua eliminada en proveedor
- [ ] Backup actualizado con nueva clave
- [ ] Cambio documentado en wiki
- [ ] Ticket cerrado con métricas
- [ ] Notificación a equipo completada

---

## 📞 Contactos de Emergencia

| Rol              | Contacto                    | Teléfono     | Respuesta |
| ---------------- | --------------------------- | ------------ | --------- |
| Security Lead    | security@byebut.com         | +54-911-xxxx | Inmediata |
| DevOps Lead      | devops@byebut.com           | +54-911-xxxx | 15 min    |
| CTO              | cto@byebut.com              | +54-911-xxxx | 30 min    |
| On-Call Engineer | oncall@byebut.pagerduty.com | PagerDuty    | 5 min     |

---

## 📚 Referencias

- [Supabase Key Management](https://supabase.com/docs/guides/api)
- [MercadoPago API Security](https://www.mercadopago.com/developers/en/docs/checkout-api)
- [SendGrid API Security](https://docs.sendgrid.com/ui/account-and-settings/api-keys)
- [AWS Key Rotation](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_credentials_access-keys.html)
- [OWASP - Secrets Management](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)

---

**Documento preparado por:** ByeBut Security Team  
**Fecha:** 4 de Agosto, 2026  
**Clasificación:** CONFIDENCIAL - Distribución restringida
