# Windows x64. Needs .NET SDK 9+ and Node.js 20+. Never bundle user-generated client.js.
param([string]$OutDir = (Join-Path $PSScriptRoot 'dist'), [string]$OfflineSource)
$ErrorActionPreference = 'Stop'
$base = Join-Path $PSScriptRoot '应用'
$staging = Join-Path ([IO.Path]::GetTempPath()) ('TeaBuild-' + [guid]::NewGuid().ToString('N'))
$web = Join-Path $staging 'web'
$dest = [IO.Path]::GetFullPath($OutDir)
$bundle = Join-Path $staging 'tea.zip'
function Add-TeaFile([string]$From,[string]$To) {
    $null = New-Item -Path (Split-Path -Parent $To) -ItemType Directory -Force
    Copy-Item -LiteralPath $From -Destination $To -Force
}
try {
    foreach($part in @('index.html','theme.css','main.js','settings.html','settings.css','settings.js',
        'icons/codex.ico','icons/dsh.ico','icons/codex.svg','icons/dsh.svg','art/codex-first.png','art/dsh-first.png',
        'art/codex.svg','art/dsh.svg','art/codex-intro.svg','art/dsh-intro.svg')){
        Add-TeaFile (Join-Path $base $part) (Join-Path $web $part)
    }
    foreach($part in @('index.js','icon.svg','cordis.patch.yml','package.json','locale/zh.json','locale/en.json')){
        Add-TeaFile (Join-Path $base "dsh-theme/$part") (Join-Path $web "recipe/$part")
    }
    $template = Join-Path $web 'recipe/client.js'
    node (Join-Path $base 'dsh-theme/build.mjs') --output $template
    if ($LASTEXITCODE) {throw '生成 DSH 主题失败'}
    node (Join-Path $base 'dsh-theme/test.mjs') --output $template
    if ($LASTEXITCODE) {throw '主题测试未通过'}
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [IO.Compression.ZipFile]::CreateFromDirectory($web,$bundle)
    $extra = @()
    if($OfflineSource){$extra = @('--source',$OfflineSource,"-p:RestorePackagesPath=$OfflineSource",'-p:NuGetAudit=false')}
    dotnet publish (Join-Path $base 'host/Sandrone.csproj') -c Release -r win-x64 --self-contained true -o "$staging/publish" "-p:TeaBundlePath=$bundle" "-p:BaseOutputPath=$staging/bin/" "-p:BaseIntermediateOutputPath=$staging/obj/" @extra
    if ($LASTEXITCODE) {throw '编译启动器失败'}
    Add-TeaFile (Join-Path $staging 'publish/Sandrone.exe') (Join-Path $dest 'Sandrone.exe')
    $manifest = Get-Content -LiteralPath (Join-Path $staging 'obj/project.assets.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $pkg = $manifest.packageFolders.PSObject.Properties.Name | Select-Object -First 1
    foreach($lib in @('microsoft.netcore.app.runtime.win-x64','microsoft.windowsdesktop.app.runtime.win-x64')){
        $dependencies=$manifest.project.frameworks.PSObject.Properties.Value.downloadDependencies
        $dep=$dependencies | Where-Object { $_.name -eq $lib } | Select-Object -First 1
        $ver=([string]$dep.version).Trim('[',']').Split(',')[0].Trim()
        $folder=Join-Path $pkg "$lib/$ver"
        foreach($notice in Get-ChildItem -LiteralPath $folder -File | Where-Object { $_.Name -match '^(LICENSE|THIRD-PARTY-NOTICES)' }){
            Add-TeaFile $notice.FullName (Join-Path $dest "licenses/$lib-$($notice.Name)")
        }
    }
    foreach($file in @('WebView2-LICENSE.txt','WebView2-NOTICE.txt','Tomlyn-LICENSE.txt')){
        Add-TeaFile (Join-Path $base "host/$file") (Join-Path $dest "licenses/$file")
    }
    foreach($file in @('使用说明.md','LICENSE','NOTICE.md')){
        if(Test-Path -LiteralPath (Join-Path $PSScriptRoot $file)){
            Add-TeaFile (Join-Path $PSScriptRoot $file) (Join-Path $dest $file)
        }
    }
    Write-Host "构建完成 $dest"
} finally {
    if(Test-Path -LiteralPath $staging){
        $actual=(Resolve-Path -LiteralPath $staging).Path
        if($actual -eq [IO.Path]::GetFullPath($staging) -and (Split-Path -Leaf $actual) -match '^TeaBuild-[0-9a-f]{32}$' -and (Split-Path -Parent $actual) -eq [IO.Path]::GetTempPath().TrimEnd([char]92)){
            Remove-Item -LiteralPath $actual -Recurse -Force
        }
    }
}

