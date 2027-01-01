$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8099

$lanIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
  Where-Object {
    $_.IPAddress -notlike '127.*' -and
    $_.IPAddress -notlike '169.254.*' -and
    $_.InterfaceAlias -notmatch 'vEthernet|Loopback|VirtualBox|VMware'
  } |
  Select-Object -First 1 -ExpandProperty IPAddress

Write-Host ''
Write-Host '=== Occupied! (里面有人！) 本地服务器已启动 ===' -ForegroundColor Red
Write-Host "本机打开: http://127.0.0.1:$port" -ForegroundColor Green
if ($lanIp) {
  Write-Host "手机同一Wi-Fi打开: http://${lanIp}:$port" -ForegroundColor Cyan
} else {
  Write-Host "未自动识别到局域网 IP，请用 ipconfig 查看本机 IPv4 后访问 :$port" -ForegroundColor Yellow
}
Write-Host '按 Ctrl+C 停止服务' -ForegroundColor DarkGray
Write-Host ''

$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if ($pyCmd) {
  & $pyCmd.Source -m http.server $port --bind 0.0.0.0 --directory $root
} elseif (Get-Command py -ErrorAction SilentlyContinue) {
  py -3 -m http.server $port --bind 0.0.0.0 --directory $root
} elseif (Test-Path 'C:\Python313\python.exe') {
  & 'C:\Python313\python.exe' -m http.server $port --bind 0.0.0.0 --directory $root
} else {
  Write-Error 'Python 3 not found in PATH. Install Python 3 or run any static server in this folder.'
}
