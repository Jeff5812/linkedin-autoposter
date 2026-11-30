# Registers the Windows scheduled tasks. Re-run it after changing "publisher" in preferences.json.
#  - "LinkedIn Autoposter": daily, writes any missing posts for the next 3 days, so each post
#    is written 1-3 days ahead and news stays fresh (runs at next login if the PC was off)
#  - "LinkedIn Autoposter Publish": every 15 min, posts approved drafts or pops up due ones (publisher "linkedin" or "manual")
#   powershell -ExecutionPolicy Bypass -File install-task.ps1                 # daily 18:00
#   powershell -ExecutionPolicy Bypass -File install-task.ps1 -Time 20:00 -AheadDays 5
#   Unregister-ScheduledTask -TaskName "LinkedIn Autoposter*" -Confirm:$false   # remove both
param(
  [string]$Time = '18:00',
  [int]$AheadDays = 3
)

$dir = $PSScriptRoot
$node = (Get-Command node -ErrorAction Stop).Source
$script = Join-Path $dir 'autoposter.mjs'
$prefs = Get-Content (Join-Path $dir 'preferences.json') -Raw | ConvertFrom-Json

# All output (including errors before the script's own log starts) goes to task-output.log.
$taskLog = Join-Path $dir 'task-output.log'
function New-NodeAction([string]$extraArgs) {
  New-ScheduledTaskAction -Execute 'powershell.exe' `
    -Argument "-NoProfile -WindowStyle Hidden -Command `"& '$node' '$script' $extraArgs *>> '$taskLog'`"" `
    -WorkingDirectory $dir
}

function New-Settings([int]$limitMinutes) {
  New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes $limitMinutes) -MultipleInstances IgnoreNew
}
$settings = New-Settings 30

Register-ScheduledTask -TaskName 'LinkedIn Autoposter' -Action (New-NodeAction "--days=$AheadDays") `
  -Trigger (New-ScheduledTaskTrigger -Daily -At $Time) `
  -Settings $settings -Description "Writes the next $AheadDays days of LinkedIn posts ($dir)" -Force |
  Select-Object TaskName, State

$publishTask = 'LinkedIn Autoposter Publish'
if ($prefs.publisher -in @('linkedin', 'manual')) {
  $now = Get-Date
  $start = $now.Date.AddHours($now.Hour).AddMinutes(15 * [math]::Ceiling(($now.Minute + 1) / 15))
  $trigger = New-ScheduledTaskTrigger -Once -At $start -RepetitionInterval (New-TimeSpan -Minutes 15)
  # In one-click mode the post window waits for you, so let the run last up to 12 hours.
  $publishSettings = if ($prefs.publisher -eq 'manual') { New-Settings 720 } else { $settings }
  $what = if ($prefs.publisher -eq 'manual') { 'Pops up LinkedIn posts to post when due' } else { 'Posts approved LinkedIn drafts when due' }
  Register-ScheduledTask -TaskName $publishTask -Action (New-NodeAction '--publish') -Trigger $trigger `
    -Settings $publishSettings -Description "$what ($dir)" -Force |
    Select-Object TaskName, State
} elseif (Get-ScheduledTask -TaskName $publishTask -ErrorAction SilentlyContinue) {
  Unregister-ScheduledTask -TaskName $publishTask -Confirm:$false
  "Removed '$publishTask' (publisher is '$($prefs.publisher)'; Postiz publishes on its own)"
}

# Reply helper on Ctrl+Alt+R. Windows only listens for a shortcut's hotkey when the
# shortcut is in the Start Menu (or on the desktop). Delete the .lnk to remove it.
$lnkPath = Join-Path ([Environment]::GetFolderPath('Programs')) 'LinkedIn Reply Helper.lnk'
$lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($lnkPath)
$lnk.TargetPath = 'powershell.exe'
$lnk.Arguments = "-NoProfile -WindowStyle Hidden -Command `"& '$node' '$script' --reply *>> '$taskLog'`""
$lnk.WorkingDirectory = $dir
$lnk.WindowStyle = 7   # minimized; the console hides itself right away
$lnk.Hotkey = 'CTRL+ALT+R'
$lnk.Description = 'Suggest LinkedIn replies for the comment on your clipboard'
$lnk.Save()
"Reply helper: copy a LinkedIn comment, then press Ctrl+Alt+R (Start Menu: LinkedIn Reply Helper)"
