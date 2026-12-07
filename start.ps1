Set-Location -LiteralPath $PSScriptRoot
while ($true) {
  & node src/index.js
  $code = $LASTEXITCODE
  if ($code -eq 0) { exit 0 }
  Write-Host "Бот завершился с кодом $code. Перезапуск через 5 секунд..."
  Start-Sleep -Seconds 5
}
