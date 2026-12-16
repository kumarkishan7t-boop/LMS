$ErrorActionPreference = "Stop"

$mysqlRoot = Join-Path $PSScriptRoot "mysql"
$mysqlHome = Get-ChildItem -Path $mysqlRoot -Directory -Filter "mysql-*-winx64" |
  Sort-Object Name -Descending |
  Select-Object -First 1
if (-not $mysqlHome) { throw "Portable MySQL not found." }

$mysqladmin = Join-Path $mysqlHome.FullName "bin\mysqladmin.exe"
& $mysqladmin --protocol=tcp -h 127.0.0.1 -P 3307 -u root shutdown
Write-Host "MySQL stopped."
