$ErrorActionPreference = 'Stop'
$api = "http://localhost:5000/api/v1"
function ErrMsg($e) { try { ($e.ErrorDetails.Message | ConvertFrom-Json).error.message } catch { $e.Exception.Message } }
function Retry($fn) { foreach ($i in 1..4) { try { return & $fn } catch { $m = ErrMsg $_; if ($m -match "reach database|closed the connection|timed out" -and $i -lt 4) { Start-Sleep -Seconds (3*$i) } else { throw } } } }
function Login($e, $p) { $t = Retry { (Invoke-RestMethod "$api/auth/login" -Method Post -ContentType 'application/json' -TimeoutSec 240 -Body (@{email=$e;password=$p}|ConvertTo-Json)).data.token }; @{ Authorization = "Bearer $t" } }
function G($h, $p)     { Retry { (Invoke-RestMethod "$api$p" -Headers $h -TimeoutSec 240).data } }
function P($h, $p, $b) { Retry { (Invoke-RestMethod "$api$p" -Method Post -Headers $h -ContentType 'application/json' -TimeoutSec 240 -Body ($b | ConvertTo-Json -Depth 10)).data } }
function Blocked($label, $fn) { try { & $fn | Out-Null; Write-Host "   FAIL: $label was allowed" -ForegroundColor Red } catch { "   correctly blocked ($label): $(ErrMsg $_)" } }

$d = Login 'distributor@faf.local' 'Demo@12345'
$sales = Login 'sales@faf.local' 'Demo@12345'
$admin = Login 'admin@faf.local' 'Admin@12345'

"1. dashboard and catalog"
$dash = G $d '/portal/dashboard'
"   $($dash.distributor.name), tier $($dash.distributor.tier), credit limit $($dash.creditLimit)"
$prods = @((G $d '/portal/products').PSObject.Properties.Value)
$list = Invoke-RestMethod "$api/portal/products" -Headers $d
$first = $list.data | Select-Object -First 1
"   products: $($list.data.Count). $($first.sku) price $($first.price) availability $($first.availability)"

"2. place an order (price comes from the tier)"
$o = P $d '/portal/orders' @{ items=@(@{ productId=$first.id; quantity=3 }) }
"   $($o.number): total $($o.total) (unit $($o.items[0].unitPrice), status $($o.status))"
$re = P $d "/portal/orders/$($o.id)/reorder" @{}
"   reorder -> $($re.number)"
P $d "/portal/orders/$($re.id)/cancel" @{} | Out-Null
"   cancelled $($re.number)"

"3. request thread with staff"
$rq = P $d '/portal/requests' @{ type='PRICE_QUOTE'; subject='Quote for 200 basins'; body='Please send a quote.' }
P $sales "/requests/$($rq.id)/reply" @{ body='We will send it today.' } | Out-Null
P $d "/portal/requests/$($rq.id)/messages" @{ body='Thank you.' } | Out-Null
$thread = G $d "/portal/requests/$($rq.id)"
"   $($thread.number): status $($thread.status), $($thread.messages.Count) messages"
P $sales "/requests/$($rq.id)/approve" @{ comment='Approved' } | Out-Null

"4. isolation"
Blocked 'distributor reading users' { G $d '/users' }
Blocked 'distributor reading staff requests' { G $d '/requests' }
Blocked 'staff using the portal' { G $sales '/portal/dashboard' }
Blocked 'admin using the portal' { G $admin '/portal/dashboard' }

"5. invoices and statement"
"   invoices: $(@((Invoke-RestMethod "$api/portal/invoices" -Headers $d).data).Count), statement balance: $((G $d '/portal/statement').balance)"
Write-Host "PHASE 7A TEST FINISHED" -ForegroundColor Green