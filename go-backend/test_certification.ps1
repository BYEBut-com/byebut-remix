# Test Certification Generation
$jsonContent = Get-Content -Path "test_certification.json" -Raw
Invoke-RestMethod -Uri "http://localhost:8081/api/v1/carbon/certifications/generate" -Method POST -ContentType "application/json" -Body $jsonContent