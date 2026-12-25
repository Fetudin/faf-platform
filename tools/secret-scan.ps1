Set-Location C:\Projects\faf-platform
"=== 2. secrets in current files (must be empty)"
git grep -nIE -f tools/patterns.txt -- . ":!*.example" ":!*.md" ":!tools/*"
"=== 3. secrets in history (must be empty)"
foreach ($r in (git rev-list --all)) { git grep -nIE -f tools/patterns.txt $r -- . ":!*.example" ":!*.md" ":!tools/*" }
"=== scan finished"
