<#
  setup.ps1 - Cài công cụ còn thiếu và build app Kenyawashed second brain trên Windows.

  Cách chạy: bấm đúp setup.bat (nằm cùng thư mục), hoặc trong PowerShell:
      powershell -ExecutionPolicy Bypass -File .\setup.ps1

  Script làm theo thứ tự:
    1. Kiểm tra máy đã có gì: Rust, Node.js, Visual C++ Build Tools, WebView2.
    2. In ra cái gì còn thiếu, dung lượng cần trên C: và D:, dung lượng còn trống. Chờ bạn gõ Y.
    3. Chỉ cài cái còn thiếu, đặt hết lên ổ chứa thư mục này (ví dụ D:\kenyawashed):
         tools\rustup, tools\cargo   Rust
         tools\node                  Node.js bản zip, không cần cài
         tools\BuildTools            Visual C++ Build Tools
         cache\npm, cache\target     bộ đệm npm và thư mục build
         temp                        file tạm trong lúc build (TEMP trỏ về đây)
    4. Build app, chép file chạy vào thư mục KenyaWashed cạnh script này.
    5. Dọn file tạm.

  Tuỳ chọn:
    -Yes        không hỏi lại, cài luôn
    -Installer  làm thêm file cài đặt (setup.exe). Công cụ đóng gói NSIS của Tauri tự tải
                khoảng 10 MB vào %LOCALAPPDATA%\tauri trên ổ C:, nên mặc định tắt.
    -Clean      build xong thì xoá cache\target và cache\npm (tiết kiệm khoảng 3 GB trên D:,
                lần build sau sẽ lâu hơn)
    -CheckOnly  chỉ kiểm tra và in kế hoạch, không cài, không build
    -AllOnD     dồn mọi thứ sang ổ D:, kể cả Windows SDK (dùng junction cho
                C:\Program Files (x86)\Windows Kits). Chỉ còn khoảng 0,3 GB của bộ cài
                Visual Studio trên C: vì Microsoft không cho đổi chỗ.
#>

param(
    [switch]$Yes,
    [switch]$Installer,
    [switch]$Clean,
    [switch]$CheckOnly,
    [switch]$AllOnD
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'   # tắt thanh tiến trình của Invoke-WebRequest cho tải nhanh hơn
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# ---------- Đường dẫn ----------
$ProjectDir = $PSScriptRoot                         # D:\kenyawashed\app_secondbrain
$BaseDir    = Split-Path $ProjectDir -Parent        # D:\kenyawashed
$ToolsDir   = Join-Path $BaseDir 'tools'
$CacheDir   = Join-Path $BaseDir 'cache'
$TempDir    = Join-Path $BaseDir 'temp'
$OutDir     = Join-Path $ProjectDir 'KenyaWashed'
$LogFile    = Join-Path $ProjectDir 'setup-log.txt'

$RustupHome = Join-Path $ToolsDir 'rustup'
$CargoHome  = Join-Path $ToolsDir 'cargo'
$NodeDir    = Join-Path $ToolsDir 'node'
$VsDir      = Join-Path $ToolsDir 'BuildTools'
$VsShared   = Join-Path $ToolsDir 'VSShared'
$VsCache    = Join-Path $CacheDir 'vs'
$TargetDir  = Join-Path $CacheDir 'target'
$NpmCache   = Join-Path $CacheDir 'npm'

# ---------- Hàm in ra màn hình ----------

# In tiêu đề một bước lớn.
function Write-Step($text) { Write-Host ""; Write-Host "==> $text" -ForegroundColor Cyan }
# In dòng báo thành công.
function Write-Ok($text) { Write-Host "  [ok] $text" -ForegroundColor Green }
# In dòng cảnh báo.
function Write-Warn($text) { Write-Host "  [!]  $text" -ForegroundColor Yellow }
# In dòng thông tin thường.
function Write-Info($text) { Write-Host "       $text" }

# ---------- Hàm kiểm tra máy ----------

# Dung lượng trống (GB) của ổ đĩa, ví dụ Get-FreeGB 'C'.
function Get-FreeGB($driveLetter) {
    $drive = Get-PSDrive -Name $driveLetter -ErrorAction SilentlyContinue
    if (-not $drive) { return 0 }
    return [math]::Round($drive.Free / 1GB, 1)
}

# Tìm cargo: ưu tiên bản đã có trên PATH, sau đó bản trong tools của script.
function Find-Cargo {
    $onPath = Get-Command cargo.exe -ErrorAction SilentlyContinue
    if ($onPath) { return @{ Path = $onPath.Source; Ours = $false } }
    $ours = Join-Path $CargoHome 'bin\cargo.exe'
    if (Test-Path $ours) { return @{ Path = $ours; Ours = $true } }
    $userCargo = Join-Path $env:USERPROFILE '.cargo\bin\cargo.exe'
    if (Test-Path $userCargo) { return @{ Path = $userCargo; Ours = $false } }
    return $null
}

# Lấy số phiên bản chính của Node (20, 22...) từ một file node.exe, lỗi thì trả 0.
function Get-NodeMajor($nodeExe) {
    try {
        $version = (& $nodeExe -v).Trim()          # ví dụ v22.12.0
        return [int]($version.TrimStart('v').Split('.')[0])
    } catch { return 0 }
}

# Tìm Node.js đủ mới (từ 20 trở lên, Vite cần vậy).
function Find-Node {
    $onPath = Get-Command node.exe -ErrorAction SilentlyContinue
    if ($onPath -and (Get-NodeMajor $onPath.Source) -ge 20) { return @{ Dir = (Split-Path $onPath.Source); Ours = $false } }
    $ours = Join-Path $NodeDir 'node.exe'
    if ((Test-Path $ours) -and (Get-NodeMajor $ours) -ge 20) { return @{ Dir = $NodeDir; Ours = $true } }
    return $null
}

# Đường dẫn vswhere.exe, công cụ của Microsoft để tìm Visual Studio đã cài.
function Get-VsWhere {
    $path = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
    if (Test-Path $path) { return $path }
    return $null
}

# Tìm bộ build C++ (MSVC). Rust trên Windows cần nó để link file .exe.
function Find-Msvc {
    $vswhere = Get-VsWhere
    if (-not $vswhere) { return $null }
    $found = & $vswhere -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -latest -property installationPath
    if ($found) { return $found.Trim() }
    return $null
}

# Kiểm tra WebView2 Runtime (Windows 10/11 mới thường có sẵn).
function Test-WebView2 {
    $id = '{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
    $keys = @(
        "HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\$id",
        "HKLM:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$id",
        "HKCU:\SOFTWARE\Microsoft\EdgeUpdate\Clients\$id"
    )
    foreach ($key in $keys) {
        $pv = (Get-ItemProperty -Path $key -Name pv -ErrorAction SilentlyContinue).pv
        if ($pv -and $pv -ne '0.0.0.0') { return $true }
    }
    return $false
}

# ---------- Hàm cài đặt ----------

# Tải một file về thư mục temp, trả về đường dẫn file.
function Get-Download($url, $fileName) {
    $dest = Join-Path $TempDir $fileName
    Write-Info "Đang tải $fileName ..."
    Invoke-WebRequest -Uri $url -OutFile $dest -UseBasicParsing
    return $dest
}

# Chạy một lệnh ngoài, dừng script nếu lệnh lỗi.
function Invoke-Checked($exe, [string[]]$arguments) {
    & $exe @arguments
    if ($LASTEXITCODE -ne 0) { throw "Lệnh '$exe $($arguments -join ' ')' lỗi, mã $LASTEXITCODE" }
}

# Cài Rust bản tối giản vào tools\rustup và tools\cargo, không sửa PATH của máy.
function Install-Rust {
    $env:RUSTUP_HOME = $RustupHome
    $env:CARGO_HOME = $CargoHome
    $installer = Get-Download 'https://win.rustup.rs/x86_64' 'rustup-init.exe'
    Invoke-Checked $installer @('-y', '--profile', 'minimal', '--default-toolchain', 'stable', '--default-host', 'x86_64-pc-windows-msvc', '--no-modify-path')
    Write-Ok "Đã cài Rust vào $ToolsDir"
}

# Tải Node.js LTS bản zip (không cần quyền admin, không ghi gì vào C:) và giải nén vào tools\node.
function Install-Node {
    $index = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
    $release = $index | Where-Object { $_.lts -and ($_.files -contains 'win-x64-zip') } | Select-Object -First 1
    if (-not $release) { throw 'Không tìm được bản Node.js LTS cho Windows' }
    $name = "node-$($release.version)-win-x64"
    $zip = Get-Download "https://nodejs.org/dist/$($release.version)/$name.zip" "$name.zip"
    Expand-Archive -Path $zip -DestinationPath $TempDir -Force
    if (Test-Path $NodeDir) { Remove-Item $NodeDir -Recurse -Force }
    Move-Item (Join-Path $TempDir $name) $NodeDir
    Write-Ok "Đã cài Node.js $($release.version) vào $NodeDir"
}

# Cài Visual C++ Build Tools, đặt thư mục cài, cache và phần dùng chung lên ổ D:.
# Bước này cần quyền admin nên Windows sẽ hỏi (UAC).
function Install-Msvc {
    $installer = Get-Download 'https://aka.ms/vs/17/release/vs_BuildTools.exe' 'vs_BuildTools.exe'
    $arguments = @(
        '--installPath', "`"$VsDir`"",
        '--path', "cache=`"$VsCache`"",
        '--path', "shared=`"$VsShared`"",
        '--add', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64',
        '--add', 'Microsoft.VisualStudio.Component.Windows11SDK.22621',
        '--passive', '--norestart', '--wait'
    )
    Write-Info 'Windows sẽ hỏi quyền admin để cài Build Tools, bạn bấm Yes.'
    $process = Start-Process -FilePath $installer -ArgumentList $arguments -Verb RunAs -Wait -PassThru
    # 3010 nghĩa là cài xong nhưng nên khởi động lại máy.
    if ($process.ExitCode -ne 0 -and $process.ExitCode -ne 3010) { throw "Cài Build Tools lỗi, mã $($process.ExitCode)" }
    if ($process.ExitCode -eq 3010) { Write-Warn 'Build Tools cài xong, Windows muốn khởi động lại sau.' }
    Write-Ok "Đã cài Visual C++ Build Tools vào $VsDir"
}

# Dồn Windows SDK sang ổ D: bằng junction: C:\Program Files (x86)\Windows Kits -> tools\WindowsKits.
# Bộ cài Visual Studio luôn ghi Windows SDK vào C:, junction làm file thật nằm trên D:.
# Cần quyền admin nên Windows sẽ hỏi (UAC).
function Enable-AllOnD {
    $kitsLink   = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits'
    $kitsTarget = Join-Path $ToolsDir 'WindowsKits'

    # Đã là junction trỏ đúng chỗ thì không làm gì.
    $item = Get-Item $kitsLink -Force -ErrorAction SilentlyContinue
    if ($item -and $item.LinkType -eq 'Junction' -and @($item.Target) -contains $kitsTarget) {
        Write-Ok "Windows Kits đã nằm trên ổ D: $kitsTarget"
        return
    }

    $helper = Join-Path $TempDir 'sdk-junction.ps1'
    @"
`$ErrorActionPreference = 'Stop'
`$link = '$kitsLink'
`$target = '$kitsTarget'
New-Item -ItemType Directory -Force -Path `$target | Out-Null
if (Test-Path `$link) {
    `$it = Get-Item `$link -Force
    if (`$it.LinkType -eq 'Junction') {
        cmd /c rmdir "`$link" | Out-Null
    } else {
        Copy-Item (Join-Path `$link '*') `$target -Recurse -Force -ErrorAction SilentlyContinue
        Remove-Item `$link -Recurse -Force
    }
}
cmd /c mklink /J "`$link" "`$target" | Out-Null
if (`$LASTEXITCODE -ne 0) { throw "mklink lỗi, mã `$LASTEXITCODE" }
"@ | Set-Content -Path $helper -Encoding UTF8
    Write-Info 'Windows sẽ hỏi quyền admin để chuyển Windows SDK sang ổ D:, bạn bấm Yes.'
    $process = Start-Process powershell -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$helper`"") -Verb RunAs -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw 'Không chuyển được Windows Kits sang ổ D:' }
    Remove-Item $helper -Force -ErrorAction SilentlyContinue
    Write-Ok "Windows SDK sẽ cài vào ổ D: qua $kitsTarget"
}

# Cài WebView2 Runtime (phần hiển thị giao diện app). Microsoft luôn cài nó vào ổ C:.
function Install-WebView2 {
    $installer = Get-Download 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' 'MicrosoftEdgeWebview2Setup.exe'
    $process = Start-Process -FilePath $installer -ArgumentList '/silent', '/install' -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw "Cài WebView2 lỗi, mã $($process.ExitCode)" }
    Write-Ok 'Đã cài WebView2 Runtime'
}

# ---------- Chương trình chính ----------

New-Item -ItemType Directory -Force -Path $ToolsDir, $CacheDir, $TempDir | Out-Null
Start-Transcript -Path $LogFile -Force | Out-Null

try {
    Write-Host "Kenyawashed second brain - cài đặt và build" -ForegroundColor Magenta
    Write-Info "Mã nguồn: $ProjectDir"
    Write-Info "Công cụ, cache, file tạm: $BaseDir"

    $driveLetter = $BaseDir.Substring(0, 1).ToUpper()
    if ($driveLetter -eq 'C') { Write-Warn 'Thư mục này đang nằm trên ổ C:. Nên giải nén vào D:\kenyawashed\app_secondbrain để đỡ tốn ổ C:.' }

    # 1. Kiểm tra máy
    Write-Step '1/5 Kiểm tra máy đã có gì'
    $cargo = Find-Cargo
    $node = Find-Node
    $msvc = Find-Msvc
    $hasWebView = Test-WebView2

    # Mỗi dòng: tên, đã có chưa, GB cần trên C:, GB cần trên ổ dự án.
    $plan = @(
        [pscustomobject]@{ Name = 'Rust';                 Have = [bool]$cargo;  C = 0;   D = 1.3; Where = $(if ($cargo) { $cargo.Path } else { "$ToolsDir\cargo" }) },
        [pscustomobject]@{ Name = 'Node.js';              Have = [bool]$node;   C = 0;   D = 0.1; Where = $(if ($node) { $node.Dir } else { $NodeDir }) },
        [pscustomobject]@{ Name = 'Visual C++ Build Tools'; Have = [bool]$msvc; C = $(if ($AllOnD) { 0.3 } else { 2.5 }); D = 3.0; Where = $(if ($msvc) { $msvc } else { $VsDir }) },
        [pscustomobject]@{ Name = 'WebView2 Runtime';     Have = $hasWebView;   C = 0.5; D = 0;   Where = 'C:\Program Files (x86)\Microsoft\EdgeWebView (Microsoft cố định)' }
    )
    foreach ($row in $plan) {
        if ($row.Have) { Write-Ok "$($row.Name) đã có: $($row.Where)" } else { Write-Warn "$($row.Name) chưa có, sẽ cài vào: $($row.Where)" }
    }

    # 2. Tính dung lượng
    Write-Step '2/5 Dung lượng cần dùng'
    $missing = $plan | Where-Object { -not $_.Have }
    $needC = [double]($missing | Measure-Object -Property C -Sum).Sum
    $needD = [double]($missing | Measure-Object -Property D -Sum).Sum + 3.5   # 3.5 GB cho node_modules và thư mục build
    $freeC = Get-FreeGB 'C'
    $freeD = Get-FreeGB $driveLetter
    Write-Info ("Ổ C: cần khoảng {0} GB, đang trống {1} GB" -f $needC, $freeC)
    Write-Info ("Ổ {0}: cần khoảng {1} GB, đang trống {2} GB" -f $driveLetter, $needD, $freeD)
    if (-not $msvc) {
        if ($AllOnD) {
            Write-Info 'Chế độ -AllOnD: Windows SDK sẽ nằm trên D: qua junction, chỉ còn khoảng 0,3 GB của bộ cài Visual Studio trên C:.'
        } else {
            Write-Info 'Build Tools luôn để một phần lên C: (Windows SDK, bộ cài Visual Studio), dù đã chuyển thư mục cài sang D:.'
            Write-Info 'Muốn dồn cả Windows SDK sang D: thì chạy setup.bat -AllOnD.'
        }
        Write-Info 'Nếu máy từng cài Visual Studio, phần dùng chung giữ nguyên chỗ cũ (Microsoft không cho đổi).'
    }
    if ($driveLetter -ne 'C' -and $freeC -lt ($needC + 1)) { Write-Warn 'Ổ C: có thể không đủ chỗ. Nên dọn bớt ổ C: trước khi cài.' }
    if ($freeD -lt $needD) { Write-Warn "Ổ $driveLetter`: có thể không đủ chỗ." }
    if (-not $missing) { Write-Ok 'Máy đã đủ công cụ, chỉ cần build.' }

    if ($CheckOnly) { Write-Info 'Chế độ -CheckOnly: dừng ở đây, chưa cài gì.'; return }

    if (-not $Yes) {
        $answer = Read-Host 'Gõ Y rồi Enter để bắt đầu (phím khác để dừng)'
        if ($answer -notmatch '^[Yy]') { Write-Info 'Đã dừng, chưa cài gì.'; return }
    }
    $freeCBefore = $freeC

    # 3. Cài cái còn thiếu
    Write-Step '3/5 Cài công cụ còn thiếu'
    # Mọi file tạm trong lúc cài và build đều vào D:\kenyawashed\temp.
    $env:TEMP = $TempDir
    $env:TMP = $TempDir
    if (-not $cargo) { Install-Rust; $cargo = Find-Cargo }
    if (-not $cargo) { $cargo = @{ Path = (Join-Path $CargoHome 'bin\cargo.exe'); Ours = $true } }
    if (-not $node) { Install-Node; $node = Find-Node }
    if ($AllOnD) { Enable-AllOnD }
    if (-not $msvc) { Install-Msvc }
    if (-not $hasWebView) { Install-WebView2 }
    if (-not $missing) { Write-Ok 'Không cần cài gì thêm.' }

    # 4. Build
    Write-Step '4/5 Build app (lần đầu mất khoảng 10 đến 20 phút)'
    if ($cargo.Ours) {
        $env:RUSTUP_HOME = $RustupHome
        $env:CARGO_HOME = $CargoHome
    }
    $env:PATH = "$(Split-Path $cargo.Path);$($node.Dir);$env:PATH"
    $env:npm_config_cache = $NpmCache
    $env:CARGO_TARGET_DIR = $TargetDir

    Push-Location $ProjectDir
    try {
        Write-Info 'Cài thư viện giao diện (npm ci) ...'
        Invoke-Checked 'npm.cmd' @('ci', '--no-audit', '--no-fund')
        Write-Info 'Build giao diện và lõi Rust ...'
        if ($Installer) {
            Invoke-Checked 'npm.cmd' @('run', 'tauri', '--', 'build', '--bundles', 'nsis')
        } else {
            Invoke-Checked 'npm.cmd' @('run', 'tauri', '--', 'build', '--no-bundle')
        }
    } finally {
        Pop-Location
    }

    # Chép file chạy ra thư mục KenyaWashed cạnh script. Dữ liệu app nằm trong KenyaWashed\data.
    $exe = Join-Path $TargetDir 'release\kenyawashed.exe'
    if (-not (Test-Path $exe)) { throw "Build xong nhưng không thấy $exe" }
    New-Item -ItemType Directory -Force -Path (Join-Path $OutDir 'data') | Out-Null
    Copy-Item $exe (Join-Path $OutDir 'KenyaWashed.exe') -Force
    Write-Ok "App: $OutDir\KenyaWashed.exe"
    # Nếu máy đang dùng bản cài cũ (shortcut desktop trỏ tới kenyawashed.exe ở thư mục gốc) thì cập nhật luôn file đó, giữ nguyên dữ liệu trong data\.
    $installedExe = Join-Path $ProjectDir 'kenyawashed.exe'
    if (Test-Path $installedExe) {
        try {
            Copy-Item $exe $installedExe -Force
            Write-Ok "Đã cập nhật bản cài cũ: $installedExe"
        } catch {
            Write-Warn "Không ghi đè được $installedExe (app đang mở?). Hãy đóng app rồi chạy lại setup.bat."
        }
    }
    if ($Installer) {
        Get-ChildItem (Join-Path $TargetDir 'release\bundle\nsis') -Filter '*.exe' | ForEach-Object {
            Copy-Item $_.FullName $ProjectDir -Force
            Write-Ok "File cài: $ProjectDir\$($_.Name) (khi cài, chọn thư mục trên ổ D:)"
        }
    }

    # 5. Dọn dẹp
    Write-Step '5/5 Dọn file tạm'
    Get-ChildItem $TempDir -Force -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
    if ($Clean) {
        Remove-Item $TargetDir, $NpmCache -Recurse -Force -ErrorAction SilentlyContinue
        Write-Ok 'Đã xoá cache build và cache npm.'
    }
    $usedC = [math]::Round($freeCBefore - (Get-FreeGB 'C'), 1)
    Write-Ok ("Ổ C: dùng thêm khoảng {0} GB trong lần chạy này" -f [math]::Max($usedC, 0))

    Write-Host ""
    Write-Host "Xong. Mở app bằng: $OutDir\KenyaWashed.exe" -ForegroundColor Green
    Write-Info 'Lần sau sửa code, chỉ cần chạy lại setup.bat: công cụ có rồi thì script bỏ qua bước cài.'
}
catch {
    Write-Host ""
    Write-Host "LỖI: $($_.Exception.Message)" -ForegroundColor Red
    Write-Info "Toàn bộ quá trình đã ghi vào $LogFile, gửi file này nếu cần sửa."
    exit 1
}
finally {
    Stop-Transcript | Out-Null
}
