$ErrorActionPreference = 'Stop'
$api = "http://localhost:5000/api/v1"
function ErrMsg($e) { try { ($e.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $e.Exception.Message } }

"0. checking backend"
$ok = $false
foreach ($i in 1..6) {
  try { $r = Invoke-RestMethod "$api/health" -TimeoutSec 60; if ($r.db -eq 'up') { $ok = $true; break } }
  catch { "   not ready ($i/6): $(ErrMsg $_)"; Start-Sleep -Seconds 5 }
}
if (-not $ok) { throw "Backend not answering. Start it with npm run dev in the backend folder." }
"   backend and database are up"

$tok = $null
foreach ($i in 1..4) {
  try { $tok = (Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -TimeoutSec 240 -Body (@{email='admin@faf.local';password='Admin@12345'}|ConvertTo-Json)).data.token; break }
  catch { "   login attempt $i failed: $(ErrMsg $_)"; Start-Sleep -Seconds 5 }
}
if (-not $tok) { throw "Login failed." }
$h = @{ Authorization = "Bearer $tok" }
function Retry($fn) {
  foreach ($i in 1..4) {
    try { return & $fn } catch {
      $m = ErrMsg $_
      if ($m -match "reach database|closed the connection|timed out" -and $i -lt 4) { "   (connection hiccup, retrying $i/3)"; Start-Sleep -Seconds (3 * $i) } else { throw }
    }
  }
}
function ApiGet($p)      { Retry { (Invoke-RestMethod "$api$p" -Headers $h -TimeoutSec 240).data } }
function ApiPost($p, $b) { Retry { (Invoke-RestMethod "$api$p" -Method Post -Headers $h -ContentType 'application/json' -TimeoutSec 240 -Body ($b | ConvertTo-Json -Depth 10)).data } }
function Step($n, $fn) { try { & $fn } catch { Write-Host "FAILED at step $n : $(ErrMsg $_)" -ForegroundColor Red; throw } }

$whs  = ApiGet '/lookup/warehouses'
$raw  = ($whs | Where-Object code -eq 'RAW').id
$rm   = ApiGet '/lookup/products?kind=RAW_MATERIAL'
$toilet = (ApiGet '/lookup/products?kind=FINISHED_GOOD' | Where-Object sku -eq 'TLT-001').id
if (-not $raw -or -not $toilet -or -not $rm) { throw "Seed data missing. Run: npm run seed:cms and npm run seed:erp in the backend folder." }

"1. buy raw materials into stock"
Step 1 { foreach ($m in $rm) { $q = if ($m.sku -eq 'RM-PACK') { 100 } else { 500 }; ApiPost '/inventory/stock/in' @{ productId=$m.id; warehouseId=$raw; quantity=$q; unitCost=$m.costPrice } | Out-Null } }
"   done"

"2. produce 10 toilets (9 good, 1 waste)"
Step 2 {
  $script:po = ApiPost '/production/orders' @{ productId=$toilet; warehouseId=$raw; plannedQty=10 }
  ApiPost "/production/orders/$($po.id)/release" @{} | Out-Null
  ApiPost "/production/orders/$($po.id)/start" @{} | Out-Null
  $script:done = ApiPost "/production/orders/$($po.id)/output" @{ qtyGood=9; qtyWaste=1 }
}
"   order $($done.orderNo): produced $($done.producedQty), waste $($done.wasteQty)"

"3. try to ship before QC release (must be blocked)"
Step 3 {
  $script:cust = ApiPost '/sales/customers' @{ name='Test Customer' }
  $script:so = ApiPost '/sales/orders' @{ customerId=$cust.id; items=@(@{ productId=$toilet; quantity=20; unitPrice=5000 }) }
  ApiPost "/sales/orders/$($so.id)/status" @{ status='APPROVED' } | Out-Null
  ApiPost "/sales/orders/$($so.id)/status" @{ status='READY' } | Out-Null
}
try { ApiPost "/sales/orders/$($so.id)/status" @{ status='SHIPPED'; warehouseId=$raw } | Out-Null; Write-Host "   FAIL: shipped quarantined stock" -ForegroundColor Red }
catch { "   correctly blocked: $(ErrMsg $_)" }

"4. QC inspect and release the batch"
Step 4 {
  $batches = (Invoke-RestMethod "$api/quality/batches?status=QUARANTINE" -Headers $h -TimeoutSec 240).data
  $script:b1 = $batches | Where-Object sku -eq 'TLT-001' | Select-Object -First 1
  $tpl = (ApiGet '/quality/templates') | Where-Object stage -eq 'FINAL' | Select-Object -First 1
  $answers = $tpl.items | ForEach-Object { @{ itemId=$_.id; pass=$true } }
  ApiPost '/quality/inspections' @{ templateId=$tpl.id; batchId=$b1.id; answers=@($answers) } | Out-Null
  ApiPost "/quality/batches/$($b1.id)/release" @{} | Out-Null
}
"   batch $($b1.batchNo) released"

"5. ship a smaller order covered by released stock"
Step 5 {
  $script:so = ApiPost '/sales/orders' @{ customerId=$cust.id; items=@(@{ productId=$toilet; quantity=2; unitPrice=5000 }) }
  ApiPost "/sales/orders/$($so.id)/status" @{ status='APPROVED' } | Out-Null
  ApiPost "/sales/orders/$($so.id)/status" @{ status='READY' } | Out-Null
  ApiPost "/sales/orders/$($so.id)/status" @{ status='SHIPPED'; warehouseId=$raw } | Out-Null
}
"   shipped"

"6. invoice, issue, pay"
Step 6 {
  $script:inv = ApiPost '/sales/invoices' @{ orderId=$so.id }
  ApiPost "/sales/invoices/$($inv.id)/issue" @{} | Out-Null
  ApiPost '/sales/payments' @{ invoiceId=$inv.id; amount=$inv.total; method='CASH' } | Out-Null
}
"   invoice total: $($inv.total)  (paid)"

"7. ledger"
Step 7 { $script:tb = ApiGet '/finance/reports/trial-balance'; $script:pl = ApiGet '/finance/reports/profit' }
$tb.rows | Format-Table code, name, debit, credit
"Total debit $($tb.totalDebit)  =  total credit $($tb.totalCredit)"
$pl | Format-List
Write-Host "ALL 7 STEPS PASSED" -ForegroundColor Green