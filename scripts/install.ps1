# Install the latest redpen release binary for Windows.
# Usage: irm https://github.com/steveyackey/redpen/releases/latest/download/install.ps1 | iex
#
# Works in Windows PowerShell 5.1 and PowerShell 7. Needs no administrator rights and changes no
# execution policy. Settings, as environment variables:
#   REDPEN_INSTALL_DIR  where redpen.exe goes (default: %LOCALAPPDATA%\Programs\redpen)
#   REDPEN_VERSION      a release such as v1.2.3 (default: the latest)

function Install-Redpen {
    # Local to this function, so the caller's session keeps its own settings.
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    $repo = 'steveyackey/redpen'
    $asset = 'redpen-windows-x86_64.zip'

    if ([Environment]::OSVersion.Platform -ne 'Win32NT') {
        throw 'install: this script is for Windows. On Linux and macOS use install.sh.'
    }
    # A 32-bit PowerShell reports the real processor in PROCESSOR_ARCHITEW6432.
    $arch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
    if ($arch -eq 'ARM64') {
        if ([Environment]::OSVersion.Version.Build -lt 22000) {
            throw 'install: redpen on ARM needs Windows 11, which can run x86-64 programs.'
        }
        Write-Host 'note: there is no ARM build yet; Windows 11 runs the x86-64 one'
    } elseif ($arch -ne 'AMD64') {
        throw "install: unsupported processor: $arch (64-bit Windows is supported)"
    }

    # Windows PowerShell 5.1 can start with TLS 1.2 turned off.
    if ($PSVersionTable.PSVersion.Major -lt 6) {
        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    }

    $dir = if ($env:REDPEN_INSTALL_DIR) { $env:REDPEN_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA 'Programs\redpen' }
    $dir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($dir)
    $tag = $env:REDPEN_VERSION
    if (-not $tag) {
        # The Windows file can arrive after the others, so take the newest release that has it.
        # GitHub refuses to answer this when many people ask from one network; then the latest one has to do.
        $releases = try { Invoke-RestMethod -UseBasicParsing -Uri "https://api.github.com/repos/$repo/releases?per_page=30" -UserAgent 'redpen' } catch { @() }
        foreach ($release in $releases) {
            if ($release.draft -or $release.prerelease) { continue }
            $names = @($release.assets | ForEach-Object { $_.name })
            if ($names -contains $asset -and $names -contains "$asset.sha256") { $tag = $release.tag_name; break }
        }
    } elseif (-not $tag.StartsWith('v')) {
        $tag = "v$tag"
    }

    $base = if ($tag) { "https://github.com/$repo/releases/download/$tag" } else { "https://github.com/$repo/releases/latest/download" }
    if (-not $tag) { $tag = 'the latest release' }
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ('redpen-install-' + [Guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path $tmp | Out-Null
    try {
        $zip = Join-Path $tmp $asset
        try {
            Invoke-WebRequest -UseBasicParsing -Uri "$base/$asset" -OutFile $zip
            Invoke-WebRequest -UseBasicParsing -Uri "$base/$asset.sha256" -OutFile "$zip.sha256"
        } catch {
            throw "install: could not download $asset of $tag; set REDPEN_VERSION to use another release. $_"
        }
        $expected = ((Get-Content -LiteralPath "$zip.sha256" -Raw).Trim() -split '\s+')[0]
        $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
        if ($expected -ne $actual) { throw "install: checksum mismatch for $asset" }
        Expand-Archive -LiteralPath $zip -DestinationPath $tmp

        $exe = Join-Path $dir 'redpen.exe'
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        Copy-Item -LiteralPath (Join-Path $tmp 'redpen.exe') -Destination "$exe.new" -Force
        # Windows cannot overwrite a running program, but it can rename one.
        if (Test-Path -LiteralPath $exe) {
            $old = "$exe.old"
            for ($n = 2; Test-Path -LiteralPath $old; $n++) {
                Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue
                if (Test-Path -LiteralPath $old) { $old = "$exe.old$n" }
            }
            Move-Item -LiteralPath $exe -Destination $old
            try { Move-Item -LiteralPath "$exe.new" -Destination $exe } catch {
                Move-Item -LiteralPath $old -Destination $exe
                throw
            }
            Remove-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue
        } else {
            Move-Item -LiteralPath "$exe.new" -Destination $exe
        }
    } finally {
        Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue
    }

    Write-Host "installed redpen ($tag) to $exe"

    # Read and write the PATH of this user as it is stored, with %NAMES% left alone.
    $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
    try {
        $path = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
        $known = $path -split ';' | ForEach-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\') }
        if ($known -notcontains $dir.TrimEnd('\')) {
            $next = if ($path.Trim(';')) { $path.TrimEnd(';') + ';' + $dir } else { $dir }
            $key.SetValue('Path', $next, [Microsoft.Win32.RegistryValueKind]::ExpandString)
            # Setting any variable this way tells running programs that the environment changed.
            [Environment]::SetEnvironmentVariable('REDPEN_INSTALL_NOTIFY', $null, 'User')
            Write-Host "added $dir to your user PATH; terminals that are already open need a restart"
        }
    } finally {
        $key.Dispose()
    }
    if (($env:Path -split ';' | ForEach-Object { $_.TrimEnd('\') }) -notcontains $dir.TrimEnd('\')) {
        $env:Path = $env:Path.TrimEnd(';') + ';' + $dir
    }
    Write-Host 'update later with: redpen update'
}

# With `iex`, $args belongs to the caller, so only look at it when this script itself was started.
if ($args.Count -gt 0 -and "$($MyInvocation.MyCommand.ScriptBlock)" -like '*function Install-Redpen*') {
    if ("$($args[0])" -notin '-h', '-help', '--help', '-?', '/?') { throw "install: unknown argument: $($args[0]) (try --help); nothing was installed" }
    @'
Install the latest redpen release for Windows.

Usage: irm https://use-redpen.dev/install.ps1 | iex

Settings, as environment variables:
  REDPEN_INSTALL_DIR  where redpen.exe goes (default: %LOCALAPPDATA%\Programs\redpen)
  REDPEN_VERSION      a release such as v1.2.3 (default: the latest)
'@
} else {
    Install-Redpen
}
