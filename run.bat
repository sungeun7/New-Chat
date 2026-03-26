@echo off
chcp 65001 >nul 2>&1

if not exist "node_modules\" (
    echo [오류] node_modules가 없습니다. install.bat를 먼저 실행하세요.
    pause
    exit /b 1
)

REM 서버 시작 (start.bat 사용)
call start.bat

exit /b 0

