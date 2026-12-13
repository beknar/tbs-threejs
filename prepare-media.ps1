# Run export_surfaces.py in the source Unreal project first.
param([string]$MusicRoot = 'I:\game assets\fanatical bundle packs')
$ErrorActionPreference = 'Stop'
$outputDir = Join-Path $PSScriptRoot 'public/local'
New-Item -ItemType Directory -Force $outputDir | Out-Null
$metal = Join-Path $MusicRoot 'Ultimate SFX and Music Bundle/Action Metal Music Pack - Volume 1 FILES'
foreach ($number in 8,10) {
    $track = Get-ChildItem $metal -Recurse -Filter "*Track_${number}_Battle_Action.mp3" | Select-Object -First 1
    Copy-Item -LiteralPath $track.FullName -Destination (Join-Path $outputDir "battle$number.mp3")
}
$rock = Join-Path $MusicRoot 'Game Music Power Bundle/Powerful  Brutal Rock Music Pack Files/Powerful & Brutal Rock Theme #2 (looped).wav'
ffmpeg -loglevel error -y -i $rock -b:a 192k (Join-Path $outputDir 'roam.mp3')
if ($LASTEXITCODE) {throw 'Rock theme conversion failed'}
Get-ChildItem (Join-Path $PSScriptRoot '.export') -File |
    Where-Object BaseName -Match '^(brick|ceiling|granite|plaster|wood|oak)-(basecolor|normal|roughness)$' |
    Where-Object Extension -In '.png','.tga' |
    ForEach-Object {
        ffmpeg -loglevel error -y -i $_.FullName -vf 'scale=1024:-1' -q:v 2 (Join-Path $outputDir "$($_.BaseName).jpg")
        if ($LASTEXITCODE) {throw "Conversion failed for $($_.Name)"}
    }
