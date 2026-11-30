# Post window for one-click mode, started by autoposter.mjs at post time.
# Exit codes: 10 = copied and opened LinkedIn, 11 = remind later, 12 = skip.
param(
  [Parameter(Mandatory)] [string]$TextFile,
  [string]$Topic = 'LinkedIn post',
  [string]$When = '',
  [string]$Image = ''
)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$text = (Get-Content -Raw -Encoding UTF8 -LiteralPath $TextFile) -replace "`r?`n", "`r`n"

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Time to post on LinkedIn'
$form.ClientSize = New-Object System.Drawing.Size(560, 660)
$form.StartPosition = 'CenterScreen'
$form.TopMost = $true
$form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
$form.BackColor = [System.Drawing.Color]::White
$form.MinimumSize = New-Object System.Drawing.Size(420, 420)

$header = New-Object System.Windows.Forms.Label
$header.Dock = 'Top'
$header.Height = 64
$header.Padding = New-Object System.Windows.Forms.Padding(16, 12, 16, 0)
$header.Text = "$Topic`r`nScheduled for $When. Edit below if you like, then copy and post."
$header.ForeColor = [System.Drawing.Color]::FromArgb(55, 65, 81)

$imageNote = New-Object System.Windows.Forms.Label
$imageNote.Dock = 'Top'
$imageNote.Height = 0
if ($Image) {
  $imageNote.Height = 74
  $imageNote.Padding = New-Object System.Windows.Forms.Padding(16, 6, 16, 6)
  $imageNote.BackColor = [System.Drawing.Color]::FromArgb(254, 243, 199)
  $imageNote.ForeColor = [System.Drawing.Color]::FromArgb(120, 53, 15)
  $imageNote.Text = "Image to attach: $Image"
}

$box = New-Object System.Windows.Forms.TextBox
$box.Multiline = $true
$box.ScrollBars = 'Vertical'
$box.Dock = 'Fill'
$box.Font = New-Object System.Drawing.Font('Segoe UI', 10.5)
$box.BorderStyle = 'FixedSingle'
$box.Text = $text

$boxPad = New-Object System.Windows.Forms.Panel
$boxPad.Dock = 'Fill'
$boxPad.Padding = New-Object System.Windows.Forms.Padding(16, 4, 16, 8)
$boxPad.Controls.Add($box)

$note = New-Object System.Windows.Forms.Label
$note.Dock = 'Bottom'
$note.Height = 40
$note.Padding = New-Object System.Windows.Forms.Padding(16, 0, 16, 0)
$note.ForeColor = [System.Drawing.Color]::FromArgb(107, 114, 128)
$note.Text = "The text goes on your clipboard. If LinkedIn's post box opens empty, click in it and press Ctrl+V."

$buttons = New-Object System.Windows.Forms.FlowLayoutPanel
$buttons.Dock = 'Bottom'
$buttons.Height = 56
$buttons.FlowDirection = 'RightToLeft'
$buttons.Padding = New-Object System.Windows.Forms.Padding(12, 8, 12, 8)

function New-Button([string]$label, [int]$width) {
  $b = New-Object System.Windows.Forms.Button
  $b.Text = $label
  $b.Width = $width
  $b.Height = 36
  $b.FlatStyle = 'Flat'
  $b
}

$open = New-Button 'Copy && open LinkedIn' 190
$open.BackColor = [System.Drawing.Color]::FromArgb(17, 24, 39)
$open.ForeColor = [System.Drawing.Color]::White
$open.DialogResult = [System.Windows.Forms.DialogResult]::OK
$later = New-Button 'Remind me in 1 hour' 170
$later.DialogResult = [System.Windows.Forms.DialogResult]::Retry
$skip = New-Button 'Skip' 80
$skip.DialogResult = [System.Windows.Forms.DialogResult]::Abort
$buttons.Controls.AddRange(@($open, $later, $skip))

# Docked controls lay out in reverse order of adding: buttons, note, header, then the box fills the rest.
$form.Controls.AddRange(@($boxPad, $imageNote, $header, $note, $buttons))
$form.AcceptButton = $open
$form.Add_Shown({ $form.Activate(); $open.Focus() })

$result = $form.ShowDialog()
switch ($result) {
  'OK' {
    $final = $box.Text.Trim()
    [System.Windows.Forms.Clipboard]::SetText($final)
    $encoded = [System.Uri]::EscapeDataString(($final -replace "`r`n", "`n"))
    $url = 'https://www.linkedin.com/feed/?shareActive=true'
    if ($encoded.Length -le 1800) { $url += "&text=$encoded" }   # longer posts rely on the clipboard
    Start-Process $url
    exit 10
  }
  'Abort' { exit 12 }
  default { exit 11 }   # 'Remind me' or the window was closed
}
