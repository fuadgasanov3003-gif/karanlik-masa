# Bu betigi PowerShell'i "Yonetici olarak calistir" ile acip calistirabilirsiniz.
# Radmin VPN ve UrbanVPN hizmetlerini durdurur ve siz manuel acmadikca Windows ile otomatik acilmasini engeller.

$services = @("RvControlSvc", "UrbanVPN-Service")

foreach ($svcName in $services) {
    $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
    if ($svc) {
        Write-Host "Durduruluyor ve Manuel yapiliyor: $svcName ..." -ForegroundColor Yellow
        Stop-Service -Name $svcName -Force -ErrorAction SilentlyContinue
        Set-Service -Name $svcName -StartupType Manual
        Write-Host "TAMAM: $svcName kapatildi (artik otomatik acilmayacak)." -ForegroundColor Green
    }
}

Stop-Process -Name "RvRvpnGui" -Force -ErrorAction SilentlyContinue
Write-Host "`nTum arka plan VPN servisleri kapatildi. Iyi oyunlar!" -ForegroundColor Cyan
