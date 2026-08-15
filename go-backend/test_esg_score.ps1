# Test ESG Score Calculation
$jsonContent = Get-Content -Path "test_esg_score.json" -Raw
Invoke-RestMethod -Uri "http://localhost:8081/api/v1/esg/calculate" -Method POST -ContentType "application/json" -Body $jsonContent