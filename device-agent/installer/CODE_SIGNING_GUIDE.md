# Guía de Firma Digital del Instalador ByeBut

## Problema

Windows SmartScreen bloquea el instalador de ByeBut porque no tiene firma digital. Esto genera el error:

```
El archivo o directorio está dañado o es ilegible.
```

## Solución

El instalador debe estar firmado con un certificado digital de código (Code Signing Certificate) para ser confiable para Windows.

## Opciones de Firma Digital

### Opción 1: Certificado Comercial (Recomendado para Producción)

1. **Obtener un certificado de firma de código** de una Autoridad Certificadora (CA) confiable:
   - DigiCert: https://www.digicert.com/signing/code-signing-certificates
   - Sectigo: https://sectigo.com/ssl-certificates-tls/code-signing
   - GlobalSign: https://www.globalsign.com/en/code-signing-certificate
   - Certum: https://www.certum.eu/certum/cert,offer_code_signing.xml

2. **Tipos de certificado**:
   - **OV (Organization Validation)**: Requiere verificación de la organización. Más confiable.
   - **EV (Extended Validation)**: Máxima confianza, verificación más rigurosa.
   - **IV (Individual Validation)**: Para desarrolladores individuales.

3. **Costo aproximado**: $100-$500 USD/año dependiendo del tipo y proveedor.

### Opción 2: Certificado de Prueba (Para Desarrollo)

Para pruebas internas, puedes usar un certificado autofirmado:

```powershell
# Crear certificado autofirmado (requiere PowerShell como administrador)
$cert = New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject "CN=ByeBut Development" `
    -CertStoreLocation "Cert:\LocalMachine\My"

# Exportar a archivo PFX
$password = ConvertTo-SecureString -String "tu_password" -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath "C:\ruta\certificado.pfx" -Password $password
```

**Nota**: Los certificados autofirmados NO serán confiables para otros usuarios. Solo sirven para pruebas en tu propia máquina.

### Opción 3: Sin Firma (No Recomendado)

Si no tienes certificado, los usuarios deben:

1. Descargar el instalador
2. Hacer clic derecho en el archivo
3. Seleccionar "Propiedades"
4. Hacer clic en "Desbloquear" en la parte inferior
5. Hacer clic en "Aceptar"
6. Ejecutar el instalador

Esto es tedioso y no escalable.

## Configuración del Script de Construcción

El script `build_installer.bat` ahora soporta firma digital automática.

### Variables de Entorno

Configura estas variables de entorno antes de ejecutar el script:

```cmd
set BYEBUT_CERT_PATH=C:\ruta\a\tu_certificado.pfx
set BYEBUT_CERT_PASSWORD=tu_contraseña
set BYEBUT_TIMESTAMP_URL=http://timestamp.digicert.com
```

### Ejecución

```cmd
cd device-agent\installer
build_installer.bat
```

El script:

1. Construirá el instalador MSI
2. Lo firmará automáticamente si el certificado está disponible
3. Mostrará el estado de la firma

## Requisitos Previos

1. **WiX Toolset**: https://wixtoolset.org/
2. **Windows SDK**: Para obtener signtool.exe
   - Incluido en Visual Studio
   - O descargar Windows SDK por separado
3. **Certificado de firma de código** (archivo .pfx)

## Verificación de Firma

Para verificar que un archivo está firmado:

```powershell
# Verificar firma de un archivo
Get-AuthenticodeSignature "C:\ruta\ByeButAgent.msi" | Format-List
```

Salida esperada:

```
Status          : Valid
SignerCertificate : [System.Security.Cryptography.X509Certificates.X509Certificate2]
```

## Solución Temporal para Usuarios Finales

Mientras obtienes un certificado, puedes instruir a los usuarios:

1. **Descargar el instalador**
2. **Hacer clic derecho** → Propiedades
3. **Marcar "Desbloquear"** si aparece
4. **Hacer clic en "Más información"** si aparece la advertencia de SmartScreen
5. **Seleccionar "Ejecutar de todos modos"**

## Recursos Adicionales

- Documentación de signtool: https://docs.microsoft.com/en-us/windows/win32/seccrypto/signtool
- Guía de firma de código de Microsoft: https://docs.microsoft.com/en-us/windows/win32/seccrypto/about-code-signing
- Lista de timestamp servers confiables: https://gist.github.com/Manouchehri/fd754e40285d9133472f837763826a83

## Costos y Tiempos

- **Certificado OV**: $200-400/año, 1-3 días de verificación
- **Certificado EV**: $400-600/año, 3-7 días de verificación
- **Certificado IV**: $100-200/año, 1-2 días de verificación

## Recomendación

Para producción, obtener un certificado **OV (Organization Validation)** de DigiCert o Sectigo. Proporciona buen balance entre costo y confianza.

Para desarrollo inmediato, usar certificado autofirmado en tu máquina de desarrollo.
