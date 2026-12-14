# ตั้งรหัสผ่านแอดมินใหม่ (ใช้เมื่อแอดมินลืมรหัสและไม่มีแอดมินคนอื่นช่วยตั้งให้) รันด้วยสิทธิ์ Administrator
#   C:\MeetingBooking\app\reset-admin.ps1                       ตั้งรหัสใหม่ให้ชื่อ admin (ถามรหัสใหม่ตอนรัน)
#   C:\MeetingBooking\app\reset-admin.ps1 -Username somchai     ตั้งให้แอดมินชื่อ somchai (ถ้ายังไม่มีจะสร้างให้)
# ขั้นตอน: สำรองฐานข้อมูลก่อนเสมอ -> ตั้งรหัสใหม่ -> session เดิมของแอดมินคนนั้นหมดอายุ ไม่ต้องหยุดเว็บ
param(
  [string] $Username = "admin",
  [string] $Root = "C:\MeetingBooking",
  [string] $NodePath = "node"
)
$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "load-env.ps1")

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw "กรุณารันด้วยสิทธิ์ Administrator" }

$envFile = Join-Path $Root ".env"
if (-not (Test-Path $envFile)) { throw "ไม่พบ $envFile" }
Import-DotEnv $envFile
Set-Location (Join-Path $Root "app")

$p1 = Read-Host "รหัสผ่านใหม่ของแอดมิน '$Username' (อย่างน้อย 4 ตัวอักษร)" -AsSecureString
$p2 = Read-Host "พิมพ์รหัสผ่านใหม่อีกครั้ง" -AsSecureString
function ConvertTo-Plain([securestring] $s) {
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
$plain = ConvertTo-Plain $p1
if ($plain -ne (ConvertTo-Plain $p2)) { throw "รหัสผ่านสองครั้งไม่ตรงกัน" }

Write-Host "สำรองฐานข้อมูลก่อนแก้..."
$out = & $NodePath backup-db.cjs (Join-Path $Root "backup") 30 "pre-reset-admin"
if ($LASTEXITCODE -ne 0) { throw "สำรองฐานข้อมูลไม่สำเร็จ จึงยังไม่ได้แก้อะไร" }
Write-Host ("สำรองไว้ที่ " + ($out | Select-Object -Last 1))

# ส่งรหัสผ่านทาง environment (ไม่ใส่ในบรรทัดคำสั่ง เพื่อไม่ให้ไปค้างในรายการ process)
$env:RESET_ADMIN_USER = $Username
$env:RESET_ADMIN_PASSWORD = $plain
try {
  & $NodePath reset-admin.cjs
  if ($LASTEXITCODE -ne 0) { throw "ตั้งรหัสผ่านไม่สำเร็จ (exit $LASTEXITCODE)" }
} finally {
  Remove-Item Env:RESET_ADMIN_PASSWORD, Env:RESET_ADMIN_USER -ErrorAction SilentlyContinue
}
Write-Host "เสร็จแล้ว เข้าสู่ระบบด้วยรหัสใหม่ได้ทันที"
