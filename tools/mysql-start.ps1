# Starts the gitignored portable MySQL 8 instance used for local development.
# This is the supported local setup and needs no external database service.
$ErrorActionPreference = "Stop"

$toolsDir = $PSScriptRoot
$mysqlRoot = Join-Path $toolsDir "mysql"
$mysqlHome = Get-ChildItem -Path $mysqlRoot -Directory -Filter "mysql-*-winx64" |
  Sort-Object Name -Descending |
  Select-Object -First 1

if (-not $mysqlHome) {
  throw "Portable MySQL not found. Download/extract MySQL 8.x into tools/mysql first."
}

$baseDir = $mysqlHome.FullName
$dataDir = Join-Path $mysqlRoot "data"
$iniPath = Join-Path $mysqlRoot "my.ini"
$mysqld = Join-Path $baseDir "bin\mysqld.exe"
$mysql = Join-Path $baseDir "bin\mysql.exe"
$mysqladmin = Join-Path $baseDir "bin\mysqladmin.exe"
$port = 3307

$ini = @"
[mysqld]
basedir=$($baseDir.Replace('\','/'))
datadir=$($dataDir.Replace('\','/'))
port=$port
bind-address=127.0.0.1
mysqlx=OFF
character-set-server=utf8mb4
collation-server=utf8mb4_0900_ai_ci
log-error=$((Join-Path $mysqlRoot 'mysql-error.log').Replace('\','/'))
"@
Set-Content -Path $iniPath -Value $ini -Encoding ASCII

if (-not (Test-Path (Join-Path $dataDir "mysql"))) {
  Write-Host "Initializing portable MySQL data directory..."
  New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
  & $mysqld --defaults-file=$iniPath --initialize-insecure
  if ($LASTEXITCODE -ne 0) { throw "mysqld initialization failed." }
}

$previousErrorAction = $ErrorActionPreference
$ErrorActionPreference = "SilentlyContinue"
& $mysqladmin --protocol=tcp -h 127.0.0.1 -P $port -u root ping 2>$null | Out-Null
$pingExit = $LASTEXITCODE
$ErrorActionPreference = $previousErrorAction

if ($pingExit -ne 0) {
  Write-Host "Starting MySQL on port $port..."
  Start-Process -FilePath $mysqld -ArgumentList "--defaults-file=$iniPath" -WindowStyle Hidden
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    Start-Sleep -Seconds 1
    $ErrorActionPreference = "SilentlyContinue"
    & $mysqladmin --protocol=tcp -h 127.0.0.1 -P $port -u root ping 2>$null | Out-Null
    $pingExit = $LASTEXITCODE
    $ErrorActionPreference = $previousErrorAction
    if ($pingExit -eq 0) { $ready = $true; break }
  }
  if (-not $ready) { throw "MySQL did not become ready. See tools/mysql/mysql-error.log." }
}

$sql = @"
CREATE DATABASE IF NOT EXISTS lims CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS lims_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS lims_shadow CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS 'lims'@'%' IDENTIFIED BY 'lims_pass';
ALTER USER 'lims'@'%' IDENTIFIED BY 'lims_pass';
GRANT ALL PRIVILEGES ON lims.* TO 'lims'@'%';
GRANT ALL PRIVILEGES ON lims_test.* TO 'lims'@'%';
GRANT ALL PRIVILEGES ON lims_shadow.* TO 'lims'@'%';
FLUSH PRIVILEGES;
"@
& $mysql --protocol=tcp -h 127.0.0.1 -P $port -u root -e $sql
if ($LASTEXITCODE -ne 0) { throw "Could not create LIMS databases/users." }

Write-Host "MySQL is ready at mysql://lims:lims_pass@127.0.0.1:$port/lims"
