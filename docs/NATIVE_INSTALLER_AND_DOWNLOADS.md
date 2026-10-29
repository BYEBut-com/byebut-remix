# Sistema de Descarga e Instalación Guiada Nativa Multiplataforma (ByeBut Remix)

## Visión General

Este documento especifica el funcionamiento del sistema de distribución, descarga e instalación guiada sin fricción para los agentes nativos de ByeBut en **Windows**, **macOS**, **Linux** y dispositivos **Móviles** (iOS / Android).

---

## 1. Arquitectura del Sistema de Descargas

```                                  +---------------------------------------+
                                  |    Navegador Web (User-Agent)         |
                                  +---------------------------------------+
                                                     |
                                         (Detección Automática de OS)
                                                     v
                                  +---------------------------------------+
                                  |    InstallWizard.tsx (Modal / Wizard) |
                                  +---------------------------------------+
                                                     |
                      +------------------------------+------------------------------+
                      |                              |                              |
                      v                              v                              v
           [ Windows (.exe / .msi) ]        [ macOS (.dmg) ]           [ Linux (.AppImage / .deb) ]
                      |                              |                              |
                      +------------------------------+------------------------------+
                                                     |
                                         (Download Auto-Trigger)
                                                     v
                                  +---------------------------------------+
                                  | Express Server (/api/downloads/*)    |
                                  +---------------------------------------+
                                                     |
                                      (302 Redirect o Direct Stream)
                                                     v
                                  +---------------------------------------+
                                  | R2 / S3 / GitHub Releases CDN         |
                                  +---------------------------------------+

```text
---

## 2. Componentes Frontend Integrados

| Componente              | Archivo                                            | Función                                                                                                                              |
| :---------------------- | :------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| **InstallWizard**       | `src/components/InstallWizard.tsx`                 | Wizard modal en 4 pasos con detección de OS, descarga de 1 clic, tutorial de instalación animado e ingreso de código de vinculación. |
| **PublicNavbar**        | `src/App.tsx`                                      | Acceso directo "Descargar App" en barra superior y menú móvil.                                                                       |
| **DownloadBar**         | `src/components/DualSegmentLanding.tsx`            | Franja interactiva multiplataforma ubicada entre el Hero y el Calculador de Impacto.                                                 |
| **ChildDevicesSection** | `src/components/dashboard/ChildDevicesSection.tsx` | Card con doble opción ("Instalar en 1 clic" recomendado + "Vincular por código") para conectar dispositivos.                         |

---

## 2.1 Degradación Honesta en Dispositivos Móviles (iOS / Android)

Cuando el `InstallWizard` detecta un sistema operativo móvil (`iOS` o `Android` via `User-Agent`):

- **Sin descargas inventadas:** No ofrece instaladores `.exe`, `.dmg` o paquetes binarios no ejecutables en móvil.
- **Redirección directa a tiendas:** Muestra enlaces directos a las tiendas oficiales (**App Store** y **Google Play Store**).
- **Integración con Guía Nativa:** Redirige al usuario a la guía de configuración nativa del SO (`Screen Time` en iOS y `Family Link` en Android), asegurando una experiencia transparente y sin fricción.

---

## 3. Endpoints del Backend Express

El servidor expone el router de descargas en `/api/downloads`:

- `GET /api/downloads/info` -> Retorna el manifiesto de versión actual, changelog y hashes SHA-256 de verificación.
- `GET /api/downloads/windows/exe` -> Descarga el instalador ejecutables `ByeBut_Setup_v1.0.0.exe`.
- `GET /api/downloads/windows/msi` -> Descarga el paquete MSI para despliegues empresariales `ByeBut_Setup_v1.0.0.msi`.
- `GET /api/downloads/mac` -> Descarga la imagen de disco `ByeBut_v1.0.0.dmg`.
- `GET /api/downloads/linux/appimage` -> Descarga el binario portátil `ByeBut-v1.0.0-x86_64.AppImage`.
- `GET /api/downloads/linux/deb` -> Descarga el paquete de instalación `byebut_1.0.0_amd64.deb`.

---

## 4. Variables de Entorno para Distribución en Producción

En el archivo `.env` o en el entorno de despliegue, configurar las URLs presignadas del almacenamiento R2 / S3 o CDN:

```env
DOWNLOAD_WIN_EXE_URL=[https://releases.byebut.com/v1.0.0/ByeBut_Setup_v1.0.0.exe](https://releases.byebut.com/v1.0.0/ByeBut_Setup_v1.0.0.exe)
DOWNLOAD_WIN_MSI_URL=[https://releases.byebut.com/v1.0.0/ByeBut_Setup_v1.0.0.msi](https://releases.byebut.com/v1.0.0/ByeBut_Setup_v1.0.0.msi)
DOWNLOAD_MAC_DMG_URL=[https://releases.byebut.com/v1.0.0/ByeBut_v1.0.0.dmg](https://releases.byebut.com/v1.0.0/ByeBut_v1.0.0.dmg)
DOWNLOAD_LINUX_APPIMAGE_URL=[https://releases.byebut.com/v1.0.0/ByeBut-v1.0.0-x86_64.AppImage](https://releases.byebut.com/v1.0.0/ByeBut-v1.0.0-x86_64.AppImage)
DOWNLOAD_LINUX_DEB_URL=[https://releases.byebut.com/v1.0.0/byebut_1.0.0_amd64.deb](https://releases.byebut.com/v1.0.0/byebut_1.0.0_amd64.deb)

```text
---

## 5. Verificación de Compilación y Calidad

El módulo fue verificado exitosamente con la suite de comprobación TypeScript:

```bash
node node_modules/typescript/bin/tsc --noEmit

```text
Resultado: **0 errores de compilación**.
