# Reply helper windows, started by autoposter.mjs --reply.
#   -Splash          "Writing replies..." while Claude works (the script closes it)
#   -DataFile <json> the comment and three reply options; "Copy" puts one on the clipboard
# Exit codes: 20/21/22 = option 1/2/3 copied, 0 = closed.
param(
  [string]$DataFile,
  [switch]$Splash
)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()
$font = New-Object System.Drawing.Font('Segoe UI', 10)
$gray = [System.Drawing.Color]::FromArgb(107, 114, 128)
$dark = [System.Drawing.Color]::FromArgb(17, 24, 39)

function New-Label([string]$text, [int]$x, [int]$y, [int]$w, [int]$h) {
  $l = New-Object System.Windows.Forms.Label
  $l.Text = $text; $l.Location = New-Object System.Drawing.Point($x, $y); $l.Size = New-Object System.Drawing.Size($w, $h)
  $l
}

if ($Splash) {
  $f = New-Object System.Windows.Forms.Form
  $f.Text = 'LinkedIn reply'
  $f.ClientSize = New-Object System.Drawing.Size(340, 80)
  $f.StartPosition = 'CenterScreen'; $f.TopMost = $true; $f.Font = $font
  $f.FormBorderStyle = 'FixedDialog'; $f.MaximizeBox = $false; $f.MinimizeBox = $false
  $f.BackColor = [System.Drawing.Color]::White
  $f.Controls.Add((New-Label 'Writing replies in your voice...' 24 28 300 24))
  $f.Add_Shown({ $f.Activate() })
  [void]$f.ShowDialog()
  exit 0
}

$data = Get-Content -Raw -Encoding UTF8 -LiteralPath $DataFile | ConvertFrom-Json
$nl = { param($s) ([string]$s) -replace "`r?`n", "`r`n" }

$form = New-Object System.Windows.Forms.Form
$form.Text = 'Reply on LinkedIn'
$form.StartPosition = 'CenterScreen'; $form.TopMost = $true; $form.Font = $font
$form.FormBorderStyle = 'FixedDialog'; $form.MaximizeBox = $false
$form.BackColor = [System.Drawing.Color]::White
$W = 600

$form.Controls.Add((New-Label 'Comment' 16 12 200 20))
$c = New-Object System.Windows.Forms.TextBox
$c.Multiline = $true; $c.ReadOnly = $true; $c.ScrollBars = 'Vertical'; $c.BorderStyle = 'FixedSingle'
$c.Location = New-Object System.Drawing.Point(16, 34); $c.Size = New-Object System.Drawing.Size(($W - 32), 64)
$c.Text = & $nl $data.comment
$c.ForeColor = $gray
$form.Controls.Add($c)
$y = 110

if ($data.error) {
  $e = New-Label $data.error 16 $y ($W - 32) 60
  $e.ForeColor = [System.Drawing.Color]::FromArgb(185, 28, 28)
  $form.Controls.Add($e)
  $close = New-Object System.Windows.Forms.Button
  $close.Text = 'Close'; $close.Size = New-Object System.Drawing.Size(90, 34); $close.Location = New-Object System.Drawing.Point(($W - 106), ($y + 70))
  $close.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($close); $form.CancelButton = $close
  $form.ClientSize = New-Object System.Drawing.Size($W, ($y + 120))
  [void]$form.ShowDialog()
  exit 0
}

$options = @(
  @{ title = 'Short'; text = $data.replies.short },
  @{ title = 'Adds a point'; text = $data.replies.engaged },
  @{ title = 'Asks back'; text = $data.replies.question }
)
$script:boxes = @()
for ($i = 0; $i -lt 3; $i++) {
  $form.Controls.Add((New-Label $options[$i].title 16 $y 200 20))
  $box = New-Object System.Windows.Forms.TextBox
  $box.Multiline = $true; $box.ScrollBars = 'Vertical'; $box.BorderStyle = 'FixedSingle'
  $box.Location = New-Object System.Drawing.Point(16, ($y + 22)); $box.Size = New-Object System.Drawing.Size(($W - 152), 96)
  $box.Text = & $nl $options[$i].text
  $form.Controls.Add($box)
  $script:boxes += $box

  $btn = New-Object System.Windows.Forms.Button
  $btn.Text = 'Copy'; $btn.FlatStyle = 'Flat'
  $btn.BackColor = $dark; $btn.ForeColor = [System.Drawing.Color]::White
  $btn.Size = New-Object System.Drawing.Size(110, 36); $btn.Location = New-Object System.Drawing.Point(($W - 126), ($y + 52))
  $btn.Tag = $i
  $btn.Add_Click({
    param($sender)
    $n = [int]$sender.Tag
    [System.Windows.Forms.Clipboard]::SetText($script:boxes[$n].Text.Trim())
    $script:choice = 20 + $n
    $form.Close()
  })
  $form.Controls.Add($btn)
  $y += 132
}

$note = New-Label "Copy one (edit it first if you like), then on LinkedIn click Reply under the comment, press Ctrl+V and Enter." 16 $y ($W - 32) 40
$note.ForeColor = $gray
$form.Controls.Add($note)
$form.ClientSize = New-Object System.Drawing.Size($W, ($y + 50))

$script:choice = 0
$form.Add_Shown({ $form.Activate() })
[void]$form.ShowDialog()
exit $script:choice
