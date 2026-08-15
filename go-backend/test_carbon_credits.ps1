# Test Carbon Credits Generation
$jsonContent = Get-Content -Path "test_carbon_credits.json" -Raw
Invoke-RestMethod -Uri "http://localhost:8081/api/v1/carbon/credits/generate" -Method POST -ContentType "application/json" -Body $jsonContent