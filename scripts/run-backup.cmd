@echo off
cd /d "D:\MunnaProjects\MOBI HOME"
call npm run db:backup >> "D:\MunnaProjects\MOBI HOME\backups\backup.log" 2>&1
