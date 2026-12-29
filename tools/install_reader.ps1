$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'Dinners\RecipeReader'
$startup = Join-Path ([Environment]::GetFolderPath('Startup')) 'Dinners Recipe Reader.lnk'
$python = (Get-Command pythonw.exe).Source
if (Get-NetTCPConnection -LocalPort 47831 -State Listen -ErrorAction SilentlyContinue) { throw 'Stop the existing reader before installing.' }
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Copy-Item -LiteralPath "$PSScriptRoot\read_recipe.py","$PSScriptRoot\recipe_service.py" -Destination $dir
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($startup)
$shortcut.TargetPath = $python
$shortcut.WorkingDirectory = $dir
$shortcut.Arguments = '-E -s "' + (Join-Path $dir 'recipe_service.py') + '"'
$shortcut.Save()
Start-Process -FilePath $python -ArgumentList $shortcut.Arguments -WorkingDirectory $dir -WindowStyle Hidden -PassThru | Select-Object Id,ProcessName
