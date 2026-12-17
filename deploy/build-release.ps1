# สร้างชุดไฟล์พร้อมติดตั้งบน server: .\deploy\build-release.ps1
# ผลลัพธ์อยู่ที่ .\release (และ release.zip) ใช้ร่วมกับ install.ps1 ในโฟลเดอร์นั้น
# เครื่องที่ติดตั้ง ต้องมีแค่ Node.js (เวอร์ชันหลักเดียวกับเครื่อง build) ไม่ต้องมีอินเทอร์เน็ตหรือ npm
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

# npm เขียนคำเตือนลง stderr ซึ่ง PowerShell 5.1 มองเป็น error จึงปิด Stop ชั่วคราว แล้วตรวจจาก exit code แทน
function Run($cmd) {
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  & cmd /c $cmd
  $code = $LASTEXITCODE; $ErrorActionPreference = $old
  if ($code -ne 0) { throw "ล้มเหลว: $cmd" }
}

$pkgVer = (Get-Content package.json -Raw | ConvertFrom-Json).version
# ใน CI: tag (เช่น v1.2.0) ต้องตรงกับ version ใน package.json กันปล่อยเวอร์ชันผิด
if ($env:GITHUB_REF_NAME -match '^v(.+)$' -and $Matches[1] -ne $pkgVer) {
  throw "tag $($env:GITHUB_REF_NAME) ไม่ตรงกับ version $pkgVer ใน package.json"
}

Run "npm ci"
Run "npx prisma generate"
Run "npm run build"

# ด่านทดสอบ: คุณสมบัติเดิมต้องใช้ได้ครบ (กติกาจอง สิทธิ์ สีตามกอง กันจองซ้อน migration และเว็บที่ build แล้ว) ไม่ผ่านจะไม่สร้าง release
$env:REQUIRE_BUILD = "1"
Run "npm test"
Remove-Item Env:REQUIRE_BUILD

$out = Join-Path (Get-Location) "release"
if (Test-Path $out) { Remove-Item -Recurse -Force $out }
Copy-Item -Recurse .next\standalone $out
New-Item -ItemType Directory -Force "$out\.next" | Out-Null
Copy-Item -Recurse .next\static "$out\.next\static"
if (Test-Path public) { Copy-Item -Recurse public "$out\public" }
Copy-Item -Recurse prisma "$out\prisma"
if (Test-Path manuals) { Copy-Item -Recurse manuals "$out\manuals" }
Remove-Item -Force "$out\prisma\*.db*" -ErrorAction SilentlyContinue
Remove-Item -Force "$out\.env*" -ErrorAction SilentlyContinue

# Prisma CLI ที่ใช้ migrate ฐานข้อมูลบน server (standalone ไม่รวมมาให้) ติดตั้งลงใน release ให้ครบ
$ver = (Get-Content package.json -Raw | ConvertFrom-Json).dependencies."@prisma/client" -replace '[^\d.]', ''
Push-Location $out
Run "npm install --no-save --omit=dev --no-audit --no-fund --ignore-scripts prisma@$ver @prisma/client@$ver"
Run "npx prisma generate --schema prisma\schema.prisma"
Pop-Location

# สคริปต์ติดตั้ง/รัน
foreach ($f in "install.bat", "install.ps1", "uninstall.ps1", "update.ps1", "restore.ps1", "run-server.ps1", "run-backup.ps1", "load-env.ps1", "ip-header.cjs", "init-db.cjs", "backup-db.cjs", "reset-admin.cjs", "reset-admin.ps1") {
  Copy-Item "deploy\$f" "$out\$f"
}

[IO.File]::WriteAllText("$out\VERSION", $pkgVer, (New-Object Text.UTF8Encoding($false)))

$zip = Join-Path (Get-Location) "release.zip"
if (Test-Path $zip) { Remove-Item -Force $zip }
Compress-Archive -Path "$out\*" -DestinationPath $zip
$hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLower()
[IO.File]::WriteAllText("$zip.sha256", "$hash  release.zip`n", (New-Object Text.UTF8Encoding($false)))
Write-Host "`nเสร็จแล้ว: เวอร์ชัน $pkgVer  $out และ $zip (sha256 $hash)"
Write-Host "บน server: แตก zip -> เปิด PowerShell (Run as administrator) -> .\install.ps1"
