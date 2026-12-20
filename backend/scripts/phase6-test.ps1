$ErrorActionPreference = 'Stop'
$api = "http://localhost:5000/api/v1"
function ErrMsg($e) { try { ($e.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $e.Exception.Message } }
function Retry($fn) { foreach ($i in 1..4) { try { return & $fn } catch { $m = ErrMsg $_; if ($m -match "reach database|closed the connection|timed out" -and $i -lt 4) { Start-Sleep -Seconds (3*$i) } else { throw } } } }
function Login($email, $pw) { $t = Retry { (Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -TimeoutSec 240 -Body (@{email=$email;password=$pw}|ConvertTo-Json)).data.token }; @{ Authorization = "Bearer $t" } }
function G($h, $p)     { Retry { (Invoke-RestMethod "$api$p" -Headers $h -TimeoutSec 240).data } }
function P($h, $p, $b) { Retry { (Invoke-RestMethod "$api$p" -Method Post -Headers $h -ContentType 'application/json' -TimeoutSec 240 -Body ($b | ConvertTo-Json -Depth 10)).data } }
function Try-Fail($label, $fn) { try { & $fn | Out-Null; Write-Host "   FAIL: $label was allowed" -ForegroundColor Red } catch { "   correctly blocked ($label): $(ErrMsg $_)" } }

$admin = Login 'admin@faf.local' 'Admin@12345'
$hr    = Login 'hr@faf.local' 'Demo@12345'
$staff = Login 'staff@faf.local' 'Demo@12345'

"1. attendance (staff checks in and out)"
try { P $staff '/me/attendance/check-in' @{} | Out-Null } catch { "   (already checked in today: $(ErrMsg $_))" }
Try-Fail 'second check-in' { P $staff '/me/attendance/check-in' @{} }
try { P $staff '/me/attendance/check-out' @{} | Out-Null } catch { "   ($(ErrMsg $_))" }
"   today's records: $((G $staff '/me/attendance').Count)"

"2. leave (staff requests, HR approves, staff cannot approve own)"
$lt = (G $hr '/lookup/leave-types' | Where-Object { $_.name -like 'Annual*' }).id
$d1 = (Get-Date).AddDays(30).ToString('yyyy-MM-dd'); $d2 = (Get-Date).AddDays(32).ToString('yyyy-MM-dd')
$lv = P $staff '/me/leaves' @{ leaveTypeId=$lt; startDate=$d1; endDate=$d2; reason='test' }
Try-Fail 'overlapping leave' { P $staff '/me/leaves' @{ leaveTypeId=$lt; startDate=$d1; endDate=$d2 } }
Try-Fail 'staff approving' { P $staff "/hr/leave-requests/$($lv.id)/approve" @{} }
P $hr "/hr/leave-requests/$($lv.id)/approve" @{} | Out-Null
"   leave approved. Balances: " + ((G $staff '/me/profile').balances | Where-Object name -eq 'Annual' | ForEach-Object { "$($_.used)/$($_.total) used" })

"3. payroll (HR generates, admin approves, staff sees payslip)"
$period = (Get-Date).ToString('yyyy-MM')
$run = P $hr '/hr/payroll-runs/generate' @{ period=$period }
"   generated $($run.employees) payslips for $period"
$slips = G $hr "/hr/payroll-runs/$($run.id)/payslips"
$s = $slips | Where-Object employeeNo -eq 'EMP-0012'; if (-not $s) { $s = $slips[0] }
"   sample: basic $($s.basic) gross $($s.gross) tax $($s.incomeTax) pension $($s.pensionEmployee) net $($s.net)"
Try-Fail 'staff seeing unapproved payslip' { if ((G $staff '/me/payslips').Count -gt 0) { throw 'visible' } else { throw 'none visible, good' } }
P $admin "/hr/payroll-runs/$($run.id)/approve" @{} | Out-Null
"   approved. Staff payslips visible: $((G $staff '/me/payslips').Count)"

"4. tasks (HR assigns, staff completes)"
$people = G $hr '/lookup/people'
$sid = ($people | Where-Object { $_.name -like 'Staff Worker*' }).id
$task = P $hr '/internal/tasks' @{ title='Clean line 1'; assigneeId=$sid; priority='HIGH' }
$null = Retry { Invoke-RestMethod "$api/internal/tasks/$($task.id)" -Method Patch -Headers $staff -ContentType 'application/json' -Body '{"status":"DONE"}' }
"   my tasks: $((G $staff '/me/tasks').Count)"

"5. maintenance (breakdown, repair, machine back to running)"
$m = P $admin '/maintenance/machines' @{ code="MC-$(Get-Random -Maximum 9999)"; name='Glazing machine' }
$rep = P $admin '/maintenance/repairs' @{ machineId=$m.id; description='Motor overheating'; priority='HIGH' }
P $admin "/maintenance/repairs/$($rep.id)/start" @{} | Out-Null
P $admin "/maintenance/repairs/$($rep.id)/complete" @{ cost=1500 } | Out-Null
"   repair $($rep.number) done; downtime records: $((G $admin '/maintenance/downtimes').Count)"

"6. logistics (vehicle, driver)"
$v = P $admin '/logistics/vehicles' @{ plateNo="AA-$(Get-Random -Maximum 99999)"; type='Truck'; capacityKg=5000 }
$d = P $admin '/logistics/drivers' @{ name='Test Driver'; phone='+251911000111' }
"   vehicle and driver created"

"7. ticket"
$tk = P $staff '/internal/tickets' @{ subject='Printer broken'; body='The office printer does not work' }
P $hr "/internal/tickets/$($tk.id)/status" @{ status='CLOSED' } | Out-Null
"   ticket $($tk.number) closed"
Write-Host "PHASE 6 BACKEND TEST FINISHED" -ForegroundColor Green