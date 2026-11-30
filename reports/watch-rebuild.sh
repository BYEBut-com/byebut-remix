#!/bin/bash
# One-off: espera a que termine el release build de byebut-sidecar y levanta pm2.
cd "C:/Users/byebu/Desktop/ByeBut Remix" || exit 1
EXE="target/release/byebut-sidecar.exe"
REF="rust-sidecar/src/lib.rs"
for i in $(seq 1 160); do
  if ! tasklist //FI "IMAGENAME eq rustc.exe" 2>/dev/null | grep -q rustc.exe \
     && ! tasklist //FI "IMAGENAME eq link.exe" 2>/dev/null | grep -q link.exe; then
    if [ -f "$EXE" ] && [ "$EXE" -nt "$REF" ]; then
      echo "build done $(date), starting byebut-sidecar-l1"
      pm2 start byebut-sidecar-l1 >/dev/null 2>&1
      sleep 20
      curl -s --max-time 15 http://127.0.0.1:8080/health | head -c 200
      exit 0
    fi
    echo "idle but exe not fresh yet $(date)"
  fi
  sleep 30
done
echo "timeout"; exit 1
