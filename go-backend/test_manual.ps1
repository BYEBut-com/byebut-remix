# Test manual data insertion for aggregation
$jsonContent = Get-Content -Path "test_manual_aggregate.json" -Raw
Invoke-RestMethod -Uri "http://localhost:8081/api/v1/carbon/calculate" -Method POST -ContentType "application/json" -Body $jsonContent