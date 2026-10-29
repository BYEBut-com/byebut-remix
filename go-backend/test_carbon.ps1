$body = Get-Content test_carbon.json -Raw
Invoke-RestMethod -Uri 'http://localhost:8081/api/v1/carbon/calculate' -Method Post -ContentType 'application/json' -Body $body | ConvertTo-Json -Depth 10
