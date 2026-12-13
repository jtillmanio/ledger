<#
.SYNOPSIS
  The Calibre sync's nightly run and desktop shortcut (task 4.4, D-133; nightly since task 4.4d, D-224).

.DESCRIPTION
  Run once by the owner (docs/OWNER-CHECKLIST.md):

    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/calibre-sync-schedule.ps1            # the nightly run
    powershell -NoProfile -ExecutionPolicy Bypass -File scripts/calibre-sync-schedule.ps1 -Shortcut  # and the shortcut

  Registers one Windows Task Scheduler task, "Ledger Calibre sync", nightly
  (03:00 unless -Time says otherwise), that runs this script with -Run:
  `npm run calibre:sync` in this repo, appended to
  %LOCALAPPDATA%\Ledger\calibre-sync.log, and nothing else. A night the PC was
  asleep or off is made up as soon as it is on again (Task Scheduler's "start
  when available"). Registering again replaces the task (schtasks /F), never
  adds a second. -Shortcut also puts "Calibre sync" on the desktop, which runs
  the sync in a window that stays open. -WhatIf says what it would do and does
  nothing. Nothing else runs in the background (D-133). -Schtasks names another
  schtasks, for the test (test/calibre-sync-schedule.test.ts); the real
  scheduler is never touched by a test.

.PARAMETER Time
  The hour of the nightly run, HH:mm in local time. Default 03:00.
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [ValidatePattern("^([01]\d|2[0-3]):[0-5]\d$")]
  [string]$Time = "03:00",
  [switch]$Shortcut,
  [switch]$Run,
  [string]$Schtasks = "schtasks.exe"
)
$ErrorActionPreference = "Stop"
$TaskName = "Ledger Calibre sync"
$Command = "npm run calibre:sync"
$repo = Split-Path -Parent $PSScriptRoot
$self = $PSCommandPath

if ($Run) {
  # What the nightly task runs.
  if ($PSCmdlet.ShouldProcess($repo, $Command)) {
    $dir = Join-Path $env:LOCALAPPDATA "Ledger"
    New-Item -ItemType Directory -Force $dir | Out-Null
    $log = Join-Path $dir "calibre-sync.log"
    Add-Content -Path $log -Value "=== $(Get-Date -Format s) $Command" -Encoding utf8
    Set-Location $repo
    cmd.exe /c "$Command >> `"$log`" 2>&1"
    exit $LASTEXITCODE
  }
  exit 0
}

# schtasks /SC DAILY has no "start when available", so the task is a Task
# Scheduler XML definition (schtasks /Create /XML). Its first start is the next
# $Time, so registering after that hour doesn't count today's as missed.
$first = [datetime]::Today.Add([timespan]::Parse($Time))
if ($first -le (Get-Date)) { $first = $first.AddDays(1) }
$esc = { param($s) [System.Security.SecurityElement]::Escape($s) }
$arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$self`" -Run"
$xml = @"
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>$(& $esc "Runs $Command nightly (scripts/calibre-sync-schedule.ps1, task 4.4d).")</Description>
  </RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>$($first.ToString("yyyy-MM-dd'T'HH:mm:ss"))</StartBoundary>
      <Enabled>true</Enabled>
      <ScheduleByDay>
        <DaysInterval>1</DaysInterval>
      </ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>InteractiveToken</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <StartWhenAvailable>true</StartWhenAvailable>
    <AllowStartOnDemand>true</AllowStartOnDemand>
    <Enabled>true</Enabled>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>powershell.exe</Command>
      <Arguments>$(& $esc $arguments)</Arguments>
    </Exec>
  </Actions>
</Task>
"@
if ($PSCmdlet.ShouldProcess($TaskName, "register nightly ($Time, made up when the PC is next on): $Command")) {
  $file = Join-Path ([System.IO.Path]::GetTempPath()) "ledger-calibre-sync-$([guid]::NewGuid()).xml"
  try {
    # schtasks reads the definition as UTF-16, the encoding its declaration names.
    Set-Content -Path $file -Value $xml -Encoding Unicode
    & $Schtasks /Create /TN $TaskName /XML $file /F
    if ($LASTEXITCODE -ne 0) { throw "schtasks could not register '$TaskName' (exit $LASTEXITCODE)" }
  } finally {
    Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue
  }
  Write-Host "Registered '$TaskName': $Command nightly at $Time, made up when the PC is next on (log: %LOCALAPPDATA%\Ledger\calibre-sync.log)."
}

if ($Shortcut) {
  $desktop = [Environment]::GetFolderPath("Desktop")
  $link = Join-Path $desktop "Calibre sync.lnk"
  if ($PSCmdlet.ShouldProcess($link, "create a shortcut that runs $Command")) {
    $shell = New-Object -ComObject WScript.Shell
    $s = $shell.CreateShortcut($link)
    $s.TargetPath = "powershell.exe"
    $s.Arguments = "-NoProfile -ExecutionPolicy Bypass -NoExit -Command `"Set-Location '$repo'; $Command`""
    $s.WorkingDirectory = $repo
    $s.Description = "Sync the Ledger with Calibre, both ways (task 4.4)"
    $s.Save()
    Write-Host "Shortcut: $link"
  }
}
