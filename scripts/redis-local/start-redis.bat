@echo off
REM Redis local para ByeBut (sin Docker).
REM Binarios: C:\Users\byebu\redis-local\redis-server.exe (Redis 5.0.14.1)
REM Puerto 6380 porque el 6379 lo ocupa el port-forward de Docker Desktop
REM (com.docker.backend.exe) que queda colgado si Docker esta pausado.
REM .env: REDIS_URL=redis://localhost:6380
cd /d C:\Users\byebu\redis-local
start "byebut-redis" /min redis-server.exe --port 6380 --bind 127.0.0.1 --save "" --appendonly no
