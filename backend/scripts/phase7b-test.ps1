$ErrorActionPreference = 'Stop'
$api = "http://localhost:5000/api/v1"
function ErrMsg($e) { try { ($e.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $e.Exception.Message } }
function Retry($fn) { foreach ($i in 1..4) { try { return & $fn } catch { $m = ErrMsg $_; if ($m -match "reach database|closed the connection|timed out" -and $i -lt 4) { Start-Sleep -Seconds (3*$i) } else { throw } } } }
function Login($e, $p) { $t = Retry { (Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -TimeoutSec 240 -Body (@{email=$e;password=$p}|ConvertTo-Json)).data.token }; @{ Authorization = "Bearer $t" } }
function G($h, $p)     { Retry { (Invoke-RestMethod "$api$p" -Headers $h -TimeoutSec 240).data } }
function P($h, $p, $b) { Retry { (Invoke-RestMethod "$api$p" -Method Post -Headers $h -ContentType 'application/json' -TimeoutSec 240 -Body ($b | ConvertTo-Json -Depth 10)).data } }
function Blocked($label, $fn) { try { & $fn | Out-Null; Write-Host "   FAIL: $label was allowed" -ForegroundColor Red } catch { "   correctly blocked ($label): $(ErrMsg $_)" } }

$sales = Login 'sales@faf.local' 'Demo@12345'
$dist  = Login 'distributor@faf.local' 'Demo@12345'
$mail  = "test$(Get-Random -Maximum 99999)@example.com"

"1. website application"
Retry { Invoke-RestMethod "$api/public/distributor-applications" -Method Post -ContentType 'application/json' -Body (@{ companyName='Test Trading PLC'; contactName='Abebe Kebede'; email=$mail; phone='+251911555666'; region='Hawassa' } | ConvertTo-Json) } | Out-Null
"   submitted as $mail"

"2. sales manager sees it and approves it"
$app = (G $sales '/onboarding/applications?limit=20') | Where-Object { $_.email -eq $mail } | Select-Object -First 1
$tier = (G $sales '/lookup/tiers') | Where-Object { $_.name -eq 'Silver' } | Select-Object -First 1
$r = P $sales "/onboarding/applications/$($app.id)/approve" @{ tierId=$tier.id; creditLimit=100000 }
"   created distributor $($r.code) for $($r.email)"
Blocked 'approving twice' { P $sales "/onboarding/applications/$($app.id)/approve" @{} }
Blocked 'distributor opening applications' { G $dist '/onboarding/applications' }

"3. email worker (cron endpoint)"
$secret = ((Get-Content "$PSScriptRoot\..\.env" | Select-String '^CRON_SECRET=').Line -split '=', 2)[1].Trim('"')
Blocked 'cron with a wrong secret' { Invoke-RestMethod "$api/cron/jobs" -Headers @{ Authorization = 'Bearer wrong' } }
$w = (Invoke-RestMethod "$api/cron/jobs" -Headers @{ Authorization = "Bearer $secret" }).data
"   worker: checked $($w.checked), sent $($w.sent), failed $($w.failed)"
Write-Host "PHASE 7B BACKEND TEST FINISHED. Look in the backend window for '[EMAIL console mode]' with the set-password link." -ForegroundColor Green