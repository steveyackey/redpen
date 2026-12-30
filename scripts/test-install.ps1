# Test install.ps1 on this machine without the network: stand-ins for the two download commands
# answer from a directory that holds a built redpen-windows-x86_64.zip and its checksum.
# Usage: scripts\test-install.ps1 -Assets DIR     (changes the user PATH, then puts it back)
param([Parameter(Mandatory = $true)][string]$Assets)

$ErrorActionPreference = 'Stop'
$Assets = (Resolve-Path $Assets).Path
$script = Get-Content -Raw (Join-Path $PSScriptRoot 'install.ps1')
$work = Join-Path ([IO.Path]::GetTempPath()) ('redpen test ' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null
$global:Asked = @()
$global:From = $Assets
$global:Refuse = $false
function global:Invoke-RestMethod { param($Uri, $UserAgent, [switch]$UseBasicParsing) $global:Asked += $Uri; if ($global:Refuse) { throw '403 rate limit exceeded' }; $files = 'redpen-windows-x86_64.zip', 'redpen-windows-x86_64.zip.sha256' | ForEach-Object { [pscustomobject]@{ name = $_ } }; @([pscustomobject]@{ tag_name = 'v9.9.0'; assets = @() }, [pscustomobject]@{ tag_name = 'v9.8.7'; assets = $files }, [pscustomobject]@{ tag_name = 'v9.8.6'; assets = $files }) }
function global:Invoke-WebRequest { param($Uri, $OutFile, [switch]$UseBasicParsing) $global:Asked += $Uri; Copy-Item (Join-Path $global:From (Split-Path $Uri -Leaf)) $OutFile }
function Check($ok, $what) { if (-not $ok) { throw "test-install: $what" }; Write-Host "ok: $what" }
function StoredPath { (Get-Item HKCU:\Environment).GetValue('Path', '', 'DoNotExpandEnvironmentNames') }

$before = StoredPath
$session = $env:Path
$policy = Get-ExecutionPolicy -Scope CurrentUser
try {
    Set-ItemProperty HKCU:\Environment Path '%USERPROFILE%\some bin;C:\Other' -Type ExpandString
    $env:REDPEN_INSTALL_DIR = $null; $env:REDPEN_VERSION = $null
    $env:LOCALAPPDATA = Join-Path $work 'local app data'
    $dir = Join-Path $env:LOCALAPPDATA 'Programs\redpen'
    $exe = Join-Path $dir 'redpen.exe'

    $asFile = Join-Path $PSScriptRoot 'install.ps1'
    $asBlock = [scriptblock]::Create($script)
    foreach ($run in { & $asFile @args }, { & $asBlock @args }) {
        Check ((& $run '--help' | Out-String) -match 'Usage: irm') '--help explains the installer'
        $message = ''
        try { & $run '--nonsense' } catch { $message = "$_" }
        Check ($message -match 'unknown argument: --nonsense') 'refuses an unknown argument'
    }
    Check (-not (Test-Path $dir) -and $global:Asked.Count -eq 0) 'neither downloads nor installs anything'

    # The arguments of a script that calls the installer are not meant for it.
    & { $script | Invoke-Expression } 'an argument of the caller'
    Check (Test-Path $exe) 'installs under LOCALAPPDATA by default'
    Check ((& $exe --version) -match '^redpen \d') 'the installed program runs'
    Check ($global:Asked[1] -eq 'https://github.com/steveyackey/redpen/releases/download/v9.8.7/redpen-windows-x86_64.zip') 'downloads the newest release that has the Windows file'
    Check ((StoredPath) -eq "%USERPROFILE%\some bin;C:\Other;$dir") 'adds the user PATH and keeps what was there'
    Check ((Get-Command redpen).Source -eq $exe) 'redpen is found in this session'

    $running = Start-Process $exe -ArgumentList 'edit', "`"$work`"", '--no-open', '-p', '48732' -PassThru -WindowStyle Hidden
    Start-Sleep 1
    Check (-not $running.HasExited) 'a redpen is running'
    $script | Invoke-Expression
    Check (Test-Path "$exe.old") 'reinstalls over a running program'
    Check ((StoredPath) -eq "%USERPROFILE%\some bin;C:\Other;$dir") 'does not add the PATH twice'
    Stop-Process -Id $running.Id; $running.WaitForExit()
    $script | Invoke-Expression
    Check (-not (Test-Path "$exe.old")) 'removes the old program once it has ended'

    $global:Refuse = $true
    $env:REDPEN_INSTALL_DIR = Join-Path $work 'refused'
    $script | Invoke-Expression
    Check (Test-Path (Join-Path $work 'refused\redpen.exe')) 'installs when GitHub does not list the releases'
    Check ($global:Asked[-2] -eq 'https://github.com/steveyackey/redpen/releases/latest/download/redpen-windows-x86_64.zip') 'takes the latest release then'

    $env:REDPEN_INSTALL_DIR = Join-Path $work 'own dir'
    $env:REDPEN_VERSION = '1.2.3'
    $script | Invoke-Expression
    Check (Test-Path (Join-Path $work 'own dir\redpen.exe')) 'REDPEN_INSTALL_DIR is used'
    Check ($global:Asked[-2] -match '/v1\.2\.3/') 'REDPEN_VERSION is used'

    $bad = Join-Path $work 'bad'
    Copy-Item $Assets $bad -Recurse
    Set-Content (Join-Path $bad 'redpen-windows-x86_64.zip.sha256') (('0' * 64) + '  redpen-windows-x86_64.zip')
    $global:From = $bad
    $env:REDPEN_INSTALL_DIR = Join-Path $work 'never'
    $message = ''
    try { $script | Invoke-Expression } catch { $message = "$_" }
    Check ($message -match 'checksum mismatch') 'refuses a file with the wrong checksum'
    Check (-not (Test-Path $env:REDPEN_INSTALL_DIR)) 'installs nothing then'
    Check ((Get-ExecutionPolicy -Scope CurrentUser) -eq $policy) 'leaves the execution policy alone'
    Check (-not (Get-Item HKCU:\Environment).GetValue('REDPEN_INSTALL_NOTIFY')) 'leaves no variable behind'
} finally {
    Set-ItemProperty HKCU:\Environment Path $before -Type ExpandString
    $env:Path = $session
    Remove-Item function:global:Invoke-RestMethod, function:global:Invoke-WebRequest
    Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host 'install.ps1 ok'
