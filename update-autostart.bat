@echo off
REM 更新 AI Service Console 任务的崩溃重启次数为 999
setlocal EnableExtensions
chcp 65001 >nul

echo 正在更新任务计划程序设置...
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ts = New-Object -ComObject 'Schedule.Service';" ^
  "$ts.Connect();" ^
  "$folder = $ts.GetFolder('\');" ^
  "$task = $folder.GetTask('AI Service Console');" ^
  "$def = $task.Definition;" ^
  "$def.Settings.RestartCount = 999;" ^
  "$def.Settings.RestartInterval = 'PT1M';" ^
  "$folder.RegisterTaskDefinition($task.Name, $def, 6, $null, $null, $def.Principal.LogonType);" ^
  "Write-Output '更新完成：RestartCount=999, RestartInterval=PT1M'"

if errorlevel 1 (
  echo.
  echo [x] 更新失败。请右键以管理员身份运行此脚本。
  pause
  exit /b 1
)

echo.
echo [√] 已成功更新任务的崩溃重启设置。
echo     现在控制台崩溃后会自动重试最多 999 次（每 1 分钟一次）。
echo.
pause
