param([switch]$Check)

$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path

function Use-RustToolchain {
    param(
        [Parameter(Mandatory = $true)][string]$CargoHome,
        [Parameter(Mandatory = $true)][string]$RustupHome
    )
    $env:CARGO_HOME = $CargoHome
    $env:RUSTUP_HOME = $RustupHome
    $env:PATH = (Join-Path $CargoHome 'bin') + ';' + $env:PATH
}

$cargo = Get-Command cargo.exe -ErrorAction SilentlyContinue
if (-not $cargo) {
    $portableCargo = Join-Path $root '.tmp/cargo'
    $portableRustup = Join-Path $root '.tmp/rustup'
    $portableRustc = Join-Path $portableRustup 'toolchains/stable-x86_64-pc-windows-msvc/bin/rustc.exe'
    $userCargo = Join-Path $env:USERPROFILE '.cargo'
    $userRustup = Join-Path $env:USERPROFILE '.rustup'

    if ((Test-Path -LiteralPath (Join-Path $portableCargo 'bin/cargo.exe')) -and (Test-Path -LiteralPath $portableRustc)) {
        Use-RustToolchain -CargoHome $portableCargo -RustupHome $portableRustup
    } elseif ((Test-Path -LiteralPath (Join-Path $userCargo 'bin/cargo.exe')) -and (Test-Path -LiteralPath $userRustup)) {
        Use-RustToolchain -CargoHome $userCargo -RustupHome $userRustup
    } else {
        throw 'No se encontró Rust. Instala Rust desde https://rustup.rs y vuelve a ejecutar el build.'
    }
}

$tauri = Join-Path $root 'node_modules/.bin/tauri.cmd'
if (!(Test-Path -LiteralPath $tauri)) {
    throw 'No se encontró Tauri. Ejecuta primero npm install.'
}

$release = Join-Path $root 'src-tauri/target/x86_64-pc-windows-msvc/release'
$running = Get-Process -ErrorAction SilentlyContinue | Where-Object {
    $_.Path -and $_.Path.StartsWith($release, [StringComparison]::OrdinalIgnoreCase)
}
if ($running) {
    $names = ($running | Select-Object -ExpandProperty ProcessName -Unique) -join ', '
    throw "Cierra Stream Buddy antes de compilar para liberar los archivos del build ($names)."
}

if ($Check) {
    & cargo.exe metadata --no-deps --format-version 1 --manifest-path (Join-Path $root 'src-tauri/Cargo.toml') | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "cargo metadata failed with exit code $LASTEXITCODE" }
    Write-Host ('Rust listo: ' + (& cargo.exe --version))
    exit 0
}

Push-Location $root
try {
    & $tauri build --target x86_64-pc-windows-msvc --config src-tauri/tauri.local.conf.json -- --locked
    if ($LASTEXITCODE -ne 0) { throw "Tauri build failed with exit code $LASTEXITCODE" }
} finally {
    Pop-Location
}
