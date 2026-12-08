# Ajusta uma captura de tela pro formato exigido pela Chrome Web Store.
#
#   powershell -ExecutionPolicy Bypass -File scripts\make-screenshot.ps1 -Path "C:\caminho\print.png"
#
# A loja exige exatamente 1280x800 (ou 640x400). Este script redimensiona a sua
# captura mantendo a proporcao e preenche o resto com o cinza do player da
# Twitch, entao nao importa a resolucao do seu monitor.
#
# Aceita PNG, JPG ou BMP. Saida: store-assets\screenshot-<n>.png

param(
    [Parameter(Mandatory = $true)][string]$Path,
    [int]$Width = 1280,
    [int]$Height = 800,
    [string]$Background = "#0E0E10"
)

Add-Type -AssemblyName System.Drawing

$source = (Resolve-Path -LiteralPath $Path).Path
$outDir = Join-Path $PSScriptRoot "..\store-assets"
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }
$outDir = (Resolve-Path $outDir).Path

$n = 1
while (Test-Path (Join-Path $outDir "screenshot-$n.png")) { $n++ }
$outFile = Join-Path $outDir "screenshot-$n.png"

$image = [System.Drawing.Image]::FromFile($source)
try {
    $canvas = New-Object System.Drawing.Bitmap($Width, $Height)
    try {
        $graphics = [System.Drawing.Graphics]::FromImage($canvas)
        try {
            $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
            $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
            $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml($Background))

            # escala pra caber inteiro, sem cortar nada
            $scale = [Math]::Min($Width / $image.Width, $Height / $image.Height)
            $w = [int][Math]::Round($image.Width * $scale)
            $h = [int][Math]::Round($image.Height * $scale)
            $x = [int](($Width - $w) / 2)
            $y = [int](($Height - $h) / 2)

            $graphics.DrawImage($image, $x, $y, $w, $h)
        }
        finally {
            $graphics.Dispose()
        }
        $canvas.Save($outFile, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    finally {
        $canvas.Dispose()
    }
}
finally {
    $image.Dispose()
}

Write-Output "$outFile  ($Width x $Height)"
