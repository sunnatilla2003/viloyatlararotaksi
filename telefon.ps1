# Telefonda o'ynash uchun: serverni lokal Wi-Fi tarmog'ida ochadi.
# Telefon va kompyuter BIR XIL Wi-Fi tarmog'ida bo'lishi kerak.
$ip = (Get-NetIPAddress -AddressFamily IPv4 |
       Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254*' } |
       Select-Object -First 1).IPAddress
Write-Host ""
Write-Host ("Telefon brauzerida oching:  http://" + $ip + ":8000") -ForegroundColor Green
Write-Host "Windows Brandmauer oynasi chiqsa - Ruxsat berish ni bosing"
Write-Host ""
Set-Location (Join-Path $PSScriptRoot "backend")
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
