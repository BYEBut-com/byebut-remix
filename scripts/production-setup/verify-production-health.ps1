param(
    [string]$BackendUrl = $env:PRODUCTION_BACKEND_URL
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($BackendUrl)) {
    throw 'Set PRODUCTION_BACKEND_URL or pass -BackendUrl with the production API origin.'
}

$parsedUrl = [Uri]$BackendUrl
if ($parsedUrl.Scheme -ne 'https' -or $parsedUrl.UserInfo) {
    throw 'BackendUrl must be an HTTPS origin and must not contain credentials.'
}

$baseUrl = $BackendUrl.TrimEnd('/')
$checks = @(
    @{ Path = '/health'; ExpectedStatus = 'ok' },
    @{ Path = '/ready'; ExpectedStatus = 'ready' }
)

Add-Type -AssemblyName System.Net.Http
$client = [System.Net.Http.HttpClient]::new()
$client.Timeout = [TimeSpan]::FromSeconds(15)
try {
    foreach ($check in $checks) {
        $url = "$baseUrl$($check.Path)"
        $httpResponse = $null
        try {
            try {
                $httpResponse = $client.GetAsync($url).GetAwaiter().GetResult()
            } catch {
                $reason = $_.Exception.GetBaseException().Message
                throw "$url could not be reached: $reason"
            }

            $statusCode = [int]$httpResponse.StatusCode
            $responseBody = $httpResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()

            if (-not $httpResponse.IsSuccessStatusCode) {
                throw "$url returned HTTP $statusCode with an unhealthy response: $responseBody"
            }

            $response = $responseBody | ConvertFrom-Json -ErrorAction Stop
            if ($response.status -ne $check.ExpectedStatus) {
                throw "$url returned status '$($response.status)'; expected '$($check.ExpectedStatus)'."
            }

            Write-Host "OK $url ($($response.status))"
        } finally {
            if ($httpResponse) {
                $httpResponse.Dispose()
            }
        }
    }
} finally {
    $client.Dispose()
}

Write-Host "Production health and readiness are OK for $baseUrl"
