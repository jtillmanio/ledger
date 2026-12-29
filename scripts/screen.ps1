# Print one annotated screen from design/mockups.html by its data-id, instead
# of reading the whole file. The native-PowerShell twin of screen.sh.
# IDs are listed in design/mockups-index.md. The start is the screen's own
# opening tag: the stylesheet names some ids too.
#
# Usage: .\scripts\screen.ps1 bulk

param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Id
)

$repoRoot = Split-Path -Parent $PSScriptRoot
$path = Join-Path $repoRoot "design/mockups.html"

# UTF-8 to read and to print: Windows PowerShell 5.1 otherwise takes the file as
# ANSI and garbles its dashes, dots and arrows.
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $utf8
$lines = [System.IO.File]::ReadAllLines($path, $utf8)

$tag = "data-id=`"$Id`""
$startIdx = -1
for ($i = 0; $i -lt $lines.Count; $i++) {
    # Contains first: it is the cheap test.
    if ($lines[$i].Contains($tag) -and $lines[$i] -cmatch '^<section class="screen[ "]') {
        $startIdx = $i
        break
    }
}

if ($startIdx -eq -1) {
    # Not Write-Error: 5.1 wraps and decorates it.
    [Console]::Error.WriteLine("No screen with id '$Id' in design/mockups.html. See design/mockups-index.md.")
    exit 1
}

for ($j = $startIdx; $j -lt $lines.Count; $j++) {
    Write-Output $lines[$j]
    if ($lines[$j] -match '^</section>') { break }   # the screen's own: a nested section is indented
}
