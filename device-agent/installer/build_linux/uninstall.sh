#!/bin/bash

echo "Desinstalando ByeBut Agent..."

# Detener y eliminar servicio systemd
if systemctl is-active --quiet byebut-agent; then
    sudo systemctl stop byebut-agent
fi

if systemctl is-enabled --quiet byebut-agent; then
    sudo systemctl disable byebut-agent
fi

if [ -f /etc/systemd/system/byebut-agent.service ]; then
    sudo rm /etc/systemd/system/byebut-agent.service
    sudo systemctl daemon-reload
fi

# Eliminar archivos
sudo rm -rf "/opt/byebut"

echo "Desinstalacion completada."
