# Chép dự phòng rồi thay hai file .exe mà chủ app đang dùng bằng bản vừa build.
# Cách dùng (app phải đang tắt):  powershell -File _ai/skills/kiem-tra-va-build/thay-exe.ps1 -Ten 2026-12-24-truoc-ten-viec
# Script chép cả hai thư mục data vào thư mục dự phòng, vì chủ app dặn phải lưu lại dữ liệu trước khi thay app
# (xem _ai/DECISIONS.md). Nó không mở nội dung dữ liệu: chỉ chép, đếm file và so mã băm.
# Bước nào không khớp thì dừng ngay, chưa thay file .exe nào.
param([Parameter(Mandatory = $true)][string]$Ten)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$new = 'D:\kenyawashed\cache\target\release\kenyawashed.exe'
$dst = Join-Path 'D:\kenyawashed\backup' $Ten
$targets = @(
  @{ file = "$root\KenyaWashed\KenyaWashed.exe"; keep = "$dst\app-trong-thu-muc-KenyaWashed.exe" },
  @{ file = "$root\kenyawashed.exe"; keep = "$dst\app-o-thu-muc-goc.exe" }
)
$datas = @(
  @{ from = "$root\KenyaWashed\data"; to = "$dst\du-lieu\KenyaWashed-data" },
  @{ from = "$root\data"; to = "$dst\du-lieu\data" }
)

if (Get-Process -Name kenyawashed -ErrorAction SilentlyContinue) { 'App đang mở. Đóng app rồi chạy lại. Chưa làm gì.'; exit 2 }
if (-not (Test-Path -LiteralPath $new)) { "Chưa có bản build ở $new. Chưa làm gì."; exit 3 }
if (Test-Path -LiteralPath $dst) { "Thư mục dự phòng $dst đã có. Chọn tên khác. Chưa làm gì."; exit 4 }

# Tên, kích thước và giờ sửa của từng file dữ liệu, để cuối cùng so lại xem việc thay app có đụng gì tới dữ liệu không.
function Get-DataList($dir) {
  if (-not (Test-Path -LiteralPath $dir)) { return @() }
  Get-ChildItem -LiteralPath $dir -Recurse -Force -File | Sort-Object FullName | ForEach-Object { '{0}|{1}|{2}' -f $_.FullName.Substring($dir.Length), $_.Length, $_.LastWriteTimeUtc.Ticks }
}
$before = @{}
foreach ($d in $datas) { $before[$d.from] = Get-DataList $d.from }

New-Item -ItemType Directory -Force "$dst\du-lieu" | Out-Null
foreach ($t in $targets) { if (Test-Path -LiteralPath $t.file) { Copy-Item -LiteralPath $t.file -Destination $t.keep } }

foreach ($d in $datas) {
  if (-not (Test-Path -LiteralPath $d.from)) { "Không có $($d.from), bỏ qua."; continue }
  robocopy $d.from $d.to /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy báo lỗi $LASTEXITCODE khi chép $($d.from)" }
  $src = Get-ChildItem -LiteralPath $d.from -Recurse -Force -File
  $cpy = Get-ChildItem -LiteralPath $d.to -Recurse -Force -File
  $same = ($src.Count -eq $cpy.Count) -and (($src | Measure-Object Length -Sum).Sum -eq ($cpy | Measure-Object Length -Sum).Sum)
  $hashOk = $true
  foreach ($f in Get-ChildItem -LiteralPath $d.from -Force -File -Filter 'brain.sqlite*') {
    $a = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    $b = (Get-FileHash -LiteralPath (Join-Path $d.to $f.Name) -Algorithm SHA256).Hash
    if ($a -ne $b) { $hashOk = $false }
  }
  '{0}: {1} file, {2:N0} KB, số file và dung lượng khớp: {3}, mã băm các file sqlite khớp: {4}' -f $d.to, $cpy.Count, (($cpy | Measure-Object Length -Sum).Sum / 1KB), $same, $hashOk
  if (-not ($same -and $hashOk)) { throw 'Bản chép dữ liệu không khớp. Dừng lại, chưa thay file .exe nào.' }
}

$note = @"
Thư mục này được tạo ngày $(Get-Date -Format 'yyyy-MM-dd HH:mm'), ngay trước khi thay file .exe của app Kenyawashed second brain.

Trong này có gì
- app-trong-thu-muc-KenyaWashed.exe, app-o-thu-muc-goc.exe: hai file app cũ.
- du-lieu\data: bản chép thư mục data nằm cạnh kenyawashed.exe ở thư mục gốc.
- du-lieu\KenyaWashed-data: bản chép thư mục data nằm trong thư mục KenyaWashed.

Cần biết
- Hai thư mục du-lieu có ghi chú thật và key AI của bạn. Đừng gửi cho ai.
- Bản app mới không xoá và không đổi ghi chú. Bản chép này chỉ để phòng khi có chuyện.
- Không cần nữa thì xoá cả thư mục này đi.

Muốn quay lại bản app cũ
- Đóng app. Chép app-trong-thu-muc-KenyaWashed.exe đè lên $root\KenyaWashed\KenyaWashed.exe, và app-o-thu-muc-goc.exe đè lên $root\kenyawashed.exe.

Muốn lấy lại ghi chú như lúc chép
- Đóng app. Chép mọi thứ trong du-lieu\data đè lên $root\data. Ghi chú viết sau lúc chép sẽ mất.
"@
[System.IO.File]::WriteAllText("$dst\DOC-TRUOC.txt", $note, (New-Object System.Text.UTF8Encoding $true))

$hash = (Get-FileHash -LiteralPath $new -Algorithm SHA256).Hash
foreach ($t in $targets) {
  Copy-Item -LiteralPath $new -Destination $t.file -Force
  if ((Get-FileHash -LiteralPath $t.file -Algorithm SHA256).Hash -ne $hash) { throw "File .exe không khớp sau khi chép: $($t.file)" }
  "Đã thay $($t.file)"
}
"sha256 của bản mới bắt đầu bằng $($hash.Substring(0, 16).ToLower())"
foreach ($d in $datas) {
  $diff = Compare-Object @($before[$d.from]) @(Get-DataList $d.from)
  '{0}: dữ liệu còn nguyên sau khi thay .exe: {1}' -f $d.from, (-not $diff)
}
'Xong.'
exit 0
