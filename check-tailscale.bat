@echo off
chcp 65001 >nul
echo ========================================
echo New-Chat TailScale 연결 확인 도구
echo ========================================
echo.

echo [1단계] TailScale 설치 확인 중...
where tailscale >nul 2>&1
if %errorlevel% neq 0 (
    echo [오류] TailScale이 설치되어 있지 않습니다.
    echo.
    echo [해결 방법]
    echo 1. TailScale 다운로드: https://tailscale.com/download
    echo 2. TailScale 설치 후 이 스크립트를 다시 실행하세요.
    echo.
    pause
    exit /b 1
)
echo [성공] TailScale이 설치되어 있습니다.
echo.

echo [2단계] TailScale 상태 확인 중...
tailscale status >nul 2>&1
if %errorlevel% neq 0 (
    echo [경고] TailScale이 실행되지 않았거나 연결되지 않았습니다.
    echo.
    echo [해결 방법]
    echo 1. TailScale 앱을 실행하세요.
    echo 2. TailScale 계정으로 로그인하세요.
    echo 3. 연결 상태가 "Connected"인지 확인하세요.
    echo.
    pause
    exit /b 1
)
echo [성공] TailScale이 실행 중입니다.
echo.

echo [3단계] TailScale IP 주소 확인 중...
for /f "tokens=*" %%i in ('tailscale ip -4 2^>nul') do set TAILSCALE_IP=%%i
if "%TAILSCALE_IP%"=="" (
    echo [경고] TailScale IP 주소를 찾을 수 없습니다.
    echo.
    echo [해결 방법]
    echo 1. TailScale이 연결되어 있는지 확인하세요.
    echo 2. tailscale status 명령어로 상태를 확인하세요.
    echo.
    pause
    exit /b 1
)
echo [성공] TailScale IP 주소: %TAILSCALE_IP%
echo.

echo [4단계] 네트워크 인터페이스 확인 중...
ipconfig | findstr /i "IPv4" | findstr /i "100\." >nul 2>&1
if %errorlevel% neq 0 (
    echo [경고] 네트워크 인터페이스에서 TailScale IP(100.x.x.x)를 찾을 수 없습니다.
    echo.
    echo [참고] TailScale IP는 100.x.x.x 형식입니다.
    echo.
) else (
    echo [성공] 네트워크 인터페이스에서 TailScale IP를 찾았습니다.
)
echo.

echo [5단계] TailScale 연결 상태 상세 확인...
echo.
tailscale status
echo.

echo ========================================
echo TailScale 설정 정보
echo ========================================
echo.
echo [TailScale IP 주소]
echo   %TAILSCALE_IP%
echo.
echo [서버 접속 주소]
echo   http://%TAILSCALE_IP%:3000
echo.
echo [다른 컴퓨터에서 접속 방법]
echo   1. 다른 컴퓨터에도 TailScale을 설치하고 같은 계정으로 로그인
echo   2. 브라우저에서 http://%TAILSCALE_IP%:3000 접속
echo.
echo [참고]
echo   - TailScale을 사용하면 포트 포워딩이 필요 없습니다.
echo   - 모든 기기가 같은 TailScale 네트워크에 연결되어 있어야 합니다.
echo   - 서버 컴퓨터와 클라이언트 컴퓨터 모두 TailScale이 실행 중이어야 합니다.
echo.
echo ========================================
echo 확인 완료
echo ========================================
echo.
pause



