@echo off
chcp 65001 >nul 2>&1
cls
echo ========================================
echo 채팅 및 파일 전송 프로그램 시작
echo ========================================
echo.

if not exist "node_modules\" (
    echo [오류] node_modules 폴더가 없습니다.
    echo 먼저 install.bat를 실행하여 의존성을 설치하세요.
    pause
    exit /b 1
)

echo 서버를 시작합니다...
echo 브라우저에서 http://localhost:3000 으로 접속하세요.
echo.
echo 종료하려면 Ctrl+C를 누르세요.
echo.

call npm start

pause
