# ByeBut Family Agent - Linux Installer

Este instalador contiene los archivos necesarios para ejecutar el agente ByeBut en Linux.

## Requisitos
- Linux (Ubuntu 18.04+, Debian 10+, Fedora 30+, Arch Linux)
- Python 3.8+ instalado
- pip3 instalado
- Privilegios de administrador (sudo)

## Instalacion
1. Descomprima el archivo ByeButAgent_Linux.tar.gz
2. Abra Terminal y navegue al directorio extraido
3. Ejecute: chmod +x install.sh
4. Ejecute: sudo ./install.sh
5. Siga las instrucciones en pantalla

## Uso
Para iniciar el agente manualmente:
```bash
cd /opt/byebut/agent
python3 main.py --device-name "Mi Dispositivo"
```

Si instalÃ³ el servicio systemd:
```bash
sudo systemctl start byebut-agent
sudo systemctl status byebut-agent
```

## Desinstalacion
Ejecute: sudo ./uninstall.sh

## Soporte
Para mas informacion, visite: https://docs.byebut.com
