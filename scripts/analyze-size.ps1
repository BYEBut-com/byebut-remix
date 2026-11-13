$dirs = @('.git', 'node_modules', 'target', 'landing-next', 'server', 'blockchain', 'rust-sidecar', 'data', 'backups', 'docs', '.agents')
cd 'C:\Users\byebu\Desktop\ByeBut Remix'
foreach ($d in $dirs) {
    if (Test-Path $d) {
        $s = 0
        try {
            $s = (Get-ChildItem $d -Recurse -File -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum
        } catch {}
        Write-Output ($d + ' ' + [math]::Round($s/1GB,2) + ' GB')
    }
}
