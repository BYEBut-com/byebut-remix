# Configura las variables de entorno de Cloudflare R2 en .env y .env.local
# Las credenciales NO deben commitearse (ambos archivos están en .gitignore).

$envFiles = @('.env', '.env.local')

$vars = [ordered]@{
  'R2_ACCOUNT_ID'          = '3855e5c720be5faa832a4e663172a56e'
  'R2_ACCESS_KEY_ID'       = '085547c878232c7f86598082b4770d31'
  'R2_SECRET_ACCESS_KEY'   = '11592ad630dd9fc4d6adda912afe4011a2476d9853eb209a9968635b41edd912'
  'R2_BUCKET'              = 'byebut'
  'R2_ENDPOINT'            = 'https://3855e5c720be5faa832a4e663172a56e.r2.cloudflarestorage.com'
  'CLOUDFLARE_API_TOKEN'   = 'cfat_VRc5AbdOFJ6ugtc0K1J4ilRxNkFOeZef2pnFtG90c8a07925'
  'CLOUDFLARE_ACCOUNT_ID'  = '3855e5c720be5faa832a4e663172a56e'
}

foreach ($file in $envFiles) {
  if (-not (Test-Path $file)) {
    New-Item -ItemType File -Path $file -Force | Out-Null
    Write-Host "Creado $file"
  }

  $lines = @(Get-Content $file -ErrorAction SilentlyContinue)

  foreach ($key in $vars.Keys) {
    $pattern = "^$key="
    $found = $lines | Where-Object { $_ -match $pattern }
    if (-not $found) {
      Add-Content -Path $file -Value "$key=$($vars[$key])"
      Write-Host "  + $key agregado a $file"
    } else {
      Write-Host "  = $key ya existe en $file (sin cambios)"
    }
  }
}

Write-Host "`n✅ Variables R2 configuradas en .env y .env.local"
Write-Host "⚠️  Recordá: NUNCA committear estos archivos."

