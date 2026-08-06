# ByeBut Family Agent - macOS Installer

Este instalador contiene los archivos necesarios para ejecutar el agente ByeBut en macOS.

## Requisitos
- macOS 10.15+
- Python 3.8+ instalado
- Privilegios de administrador (sudo)

## Instalacion
1. Descomprima el archivo ByeButAgent_macOS.tar.gz
2. Abra Terminal y navegue al directorio extraido
3. Ejecute: chmod +x install.sh
4. Ejecute: sudo ./install.sh
5. Siga las instrucciones en pantalla

## Uso
Para iniciar el agente:
```bash
cd /Applications/ByeBut/agent
python3 main.py --device-name "Mi Dispositivo"
```

## Desinstalacion
Ejecute: sudo ./uninstall.sh

## Soporte
Para mas informacion, visite: https://docs.byebut.com
