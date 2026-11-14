-- =============================================================================
-- MIGRACIÓN: Habilitar RLS en todas las tablas críticas
-- Fecha: 2026-08-21
-- Descripción: Habilita Row Level Security en todas las tablas que tienen políticas
--              pero RLS está deshabilitado. Esto es CRÍTICO para la seguridad.
-- =============================================================================

-- =============================================================================
-- TABLAS CRÍTICAS DE USUARIOS
-- =============================================================================

-- profiles: Datos personales de usuarios
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- children: Datos de menores (MUY sensible - COPPA/GDPR)
ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;

-- users: Cuentas de padres/tutores
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- users_backup: Backup de cuentas de padres
ALTER TABLE public.users_backup ENABLE ROW LEVEL SECURITY;

-- devices: Dispositivos registrados
ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;

-- subscriptions: Datos de pagos
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

-- notifications: Notificaciones in-app
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- notification_preferences: Preferencias de notificación
ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;

-- user_consents: Consentimientos de usuario (GDPR/COPPA)
ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

-- user_email_verifications: Verificaciones de email
ALTER TABLE public.user_email_verifications ENABLE ROW LEVEL SECURITY;

-- user_preferences: Preferencias de usuario
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE GAMIFICACIÓN FAMILIAR
-- =============================================================================

-- family_challenges: Retos/pactos familiares
ALTER TABLE public.family_challenges ENABLE ROW LEVEL SECURITY;

-- family_members: Miembros familiares
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;

-- family_messages: Mensajes familiares
ALTER TABLE public.family_messages ENABLE ROW LEVEL SECURITY;

-- family_state: Estado de gamificación familiar
ALTER TABLE public.family_state ENABLE ROW LEVEL SECURITY;

-- kid_habits: Hábitos de niños
ALTER TABLE public.kid_habits ENABLE ROW LEVEL SECURITY;

-- medals_of_honor: Medallas al mérito
ALTER TABLE public.medals_of_honor ENABLE ROW LEVEL SECURITY;

-- reward_requests: Solicitudes de recompensas
ALTER TABLE public.reward_requests ENABLE ROW LEVEL SECURITY;

-- weekend_quests: Aventuras de fin de semana
ALTER TABLE public.weekend_quests ENABLE ROW LEVEL SECURITY;

-- xp_transactions: Transacciones de puntos XP
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE ORGANIZACIONES
-- =============================================================================

-- organizations: Organizaciones B2B/B2G
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- organization_members: Miembros de organizaciones
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;

-- organization_metrics: Métricas ESG de organizaciones
ALTER TABLE public.organization_metrics ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE DISPOSITIVOS Y CONTROL PARENTAL
-- =============================================================================

-- rules: Reglas de ejecución
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;

-- curfew_configs: Configuraciones de horarios
ALTER TABLE public.curfew_configs ENABLE ROW LEVEL SECURITY;

-- device_groups: Grupos de dispositivos
ALTER TABLE public.device_groups ENABLE ROW LEVEL SECURITY;

-- device_unlock_tokens: Tokens de desbloqueo
ALTER TABLE public.device_unlock_tokens ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE INVITACIONES Y COMUNIDAD
-- =============================================================================

-- invitations: Invitaciones de usuarios
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;

-- community_groups: Grupos comunitarios
ALTER TABLE public.community_groups ENABLE ROW LEVEL SECURITY;

-- community_members: Miembros de comunidades
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;

-- community_messages: Mensajes de comunidades
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE UBICACIONES
-- =============================================================================

-- locations: Ubicaciones geográficas
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE AUDITORÍA Y COMPLIANCE
-- =============================================================================

-- deletion_requests: Solicitudes de eliminación (GDPR Art.17)
ALTER TABLE public.deletion_requests ENABLE ROW LEVEL SECURITY;

-- relay_sessions: Sesiones de retransmisión cifrada
ALTER TABLE public.relay_sessions ENABLE ROW LEVEL SECURITY;

-- usage_logs: Logs de uso
ALTER TABLE public.usage_logs ENABLE ROW LEVEL SECURITY;

-- verification_codes: Códigos de verificación
ALTER TABLE public.verification_codes ENABLE ROW LEVEL SECURITY;

-- report_history: Historia de reportes
ALTER TABLE public.report_history ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE BLOG Y CONTENIDO
-- =============================================================================

-- blog_posts: Publicaciones del blog
ALTER TABLE public.blog_posts ENABLE ROW LEVEL SECURITY;

-- blog_post_tags: Etiquetas de posts
ALTER TABLE public.blog_post_tags ENABLE ROW LEVEL SECURITY;

-- content_categories: Categorías de contenido
ALTER TABLE public.content_categories ENABLE ROW LEVEL SECURITY;

-- content_tags: Etiquetas de contenido
ALTER TABLE public.content_tags ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE ESG Y SOSTENIBILIDAD
-- =============================================================================

-- esg_reports: Reportes ESG
ALTER TABLE public.esg_reports ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE DESCARGAS Y GUÍAS
-- =============================================================================

-- guide_downloads: Descargas de guías
ALTER TABLE public.guide_downloads ENABLE ROW LEVEL SECURITY;

-- pdf_guides: Guías PDF
ALTER TABLE public.pdf_guides ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE ALERTAS
-- =============================================================================

-- alerts: Alertas del sistema
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE ACTIVIDAD Y AUDITORÍA
-- =============================================================================

-- activity_logs: Logs de actividad (ya tiene RLS habilitado, pero por seguridad)
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- admin_audit_log: Logs de auditoría administrativa
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;

-- audit_log: Logs de auditoría de seguridad
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE CARBONO Y CRÉDITOS
-- =============================================================================

-- carbon_purchases: Compras de créditos de carbono
ALTER TABLE public.carbon_purchases ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE DPA Y PROVEEDORES
-- =============================================================================

-- dpa_providers: Proveedores de DPA (GDPR Art.28)
ALTER TABLE public.dpa_providers ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- TABLAS DE MALWARE Y ESCANEO
-- =============================================================================

-- malware_scan_logs: Logs de escaneo de malware
ALTER TABLE public.malware_scan_logs ENABLE ROW LEVEL SECURITY;

-- =============================================================================
-- COMENTARIO FINAL
-- =============================================================================
-- Esta migración habilita RLS en todas las tablas que tienen políticas definidas.
-- Las políticas ya existen (creadas en migraciones anteriores), pero RLS estaba
-- deshabilitado, lo que significaba que las políticas NO se ejecutaban.
--
-- Después de esta migración, todas las políticas de seguridad estarán activas
-- y los datos estarán protegidos correctamente.
-- =============================================================================
