# Rotación urgente de credenciales

**Actualizado:** 27 de octubre de 2026
**Estado:** La auditoría local encontró credenciales con formato real en archivos versionados. Las copias detectadas en el árbol de trabajo se están retirando o redactando; el historial Git puede conservar versiones anteriores.
**Importante:** No se rotó ni verificó ninguna credencial y no se consultaron proveedores externos. Hasta completar la rotación, considerar comprometidos los valores que hayan estado versionados.

## Alcance detectado

Se encontraron valores que requieren revisión y rotación en estas categorías:

- Supabase: claves de API y contraseña de base de datos.
- Mercado Pago: credenciales de acceso y clave pública. No se modificaron; el usuario revisará su configuración.
- Cloudflare/R2, Twilio y SendGrid.
- Stripe y secretos de aplicación, sesión, JWT y cifrado.

Este documento y el código del repositorio no deben volver a incluir los valores. Usar únicamente nombres de variables de entorno y mantener los valores fuera de Git y de los registros.

## Acciones pendientes

1. Revocar y regenerar las credenciales expuestas desde los paneles oficiales, con permisos mínimos.
2. Para Mercado Pago, revisar primero el estado de la cuenta y reemplazar cualquier credencial que haya quedado expuesta en Git.
3. Revisar los registros de acceso y actividad de cada proveedor desde la fecha de la exposición.
4. Actualizar los secretos locales y los entornos autorizados sin copiarlos a archivos versionados.
5. Evaluar por separado la purga del historial Git: requiere coordinación porque cambia los hashes y las referencias de todos los clones.

La eliminación de una credencial del árbol actual no la invalida ni la elimina de commits anteriores.
