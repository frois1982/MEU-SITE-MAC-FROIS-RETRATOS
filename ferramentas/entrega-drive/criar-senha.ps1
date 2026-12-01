# Cria a senha de ligacao entre o site e o Google Drive (so na primeira vez), guarda em .env.local
# e copia para a area de transferencia. A senha nao aparece na tela. Rodar de novo apenas copia a mesma.
param([string]$Arquivo = (Join-Path $PSScriptRoot '..\..\.env.local'))
$ErrorActionPreference = 'Stop'
$Arquivo = [IO.Path]::GetFullPath($Arquivo)
$texto = [IO.File]::ReadAllText($Arquivo)
$achou = [regex]::Match($texto, '(?m)^ENTREGAS_CHAVE=([^\r\n]+)')
if ($achou.Success) {
  $chave = $achou.Groups[1].Value.Trim().Trim('"')
} else {
  $bytes = New-Object byte[] 24
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $chave = -join ($bytes | ForEach-Object { $_.ToString('x2') })
  $quebra = if ($texto.Length -and -not $texto.EndsWith("`n")) { "`n" } else { '' }
  [IO.File]::AppendAllText($Arquivo, "${quebra}ENTREGAS_CHAVE=$chave`n")
}
Set-Clipboard -Value $chave
Write-Host 'Pronto. A senha foi copiada. Agora cole (Ctrl+V) no campo Valor da propriedade CHAVE, no Apps Script, e salve.'
