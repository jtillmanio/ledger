# A stand-in for schtasks.exe, for test/calibre-sync-schedule.test.ts (task
# 4.4, TASK-082; task 4.4d, TASK-255): the real scheduler is never touched by a
# test. It keeps its tasks in the JSON file FAKE_SCHTASKS_STATE, one per /TN,
# and answers /Create /XML as schtasks does: the task is read from the XML
# file, /XML takes no /SC, /ST or /TR beside it, and a task name already there
# is refused unless /F replaces it.
$state = $env:FAKE_SCHTASKS_STATE
$tasks = @{}
if (Test-Path $state) {
  (Get-Content $state -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $tasks[$_.Name] = $_.Value }
}
if ($args[0] -ne "/Create") { Write-Error "fake schtasks: only /Create"; exit 2 }
$opts = @{}
$force = $false
for ($i = 1; $i -lt $args.Count; $i++) {
  if ($args[$i] -eq "/F") { $force = $true; continue }
  $opts[$args[$i]] = $args[$i + 1]
  $i++
}
if (-not $opts.ContainsKey("/XML")) { [Console]::Error.WriteLine("fake schtasks: only /Create /XML"); exit 2 }
foreach ($o in "/SC", "/D", "/ST", "/TR") {
  if ($opts.ContainsKey($o)) { [Console]::Error.WriteLine("ERROR: Invalid syntax. Option '$o' is not allowed with '/XML'."); exit 1 }
}
$file = $opts["/XML"]
if (-not (Test-Path $file)) { [Console]::Error.WriteLine("ERROR: The system cannot find the file specified."); exit 1 }
$name = $opts["/TN"]
if ($tasks.ContainsKey($name) -and -not $force) {
  [Console]::Error.WriteLine("ERROR: Cannot create a file when that file already exists.")
  exit 1
}
# XmlDocument.Load reads the file's byte-order mark, as schtasks does (UTF-16).
$doc = New-Object System.Xml.XmlDocument
$doc.Load((Resolve-Path $file).Path)
$trigger = $doc.Task.Triggers.CalendarTrigger
$exec = $doc.Task.Actions.Exec
$schedule = if ($trigger.ScheduleByDay -and $trigger.ScheduleByDay.DaysInterval -eq "1") { "DAILY" } else { "OTHER" }
$tasks[$name] = [ordered]@{
  schedule = $schedule
  time = ([datetime]$trigger.StartBoundary).ToString("HH:mm")
  startWhenAvailable = ($doc.Task.Settings.StartWhenAvailable -eq "true")
  run = "$($exec.Command) $($exec.Arguments)"
}
$tasks | ConvertTo-Json -Depth 4 | Set-Content -Path $state -Encoding utf8
Write-Output "SUCCESS: The scheduled task `"$name`" has successfully been created."
exit 0
