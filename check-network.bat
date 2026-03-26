@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul 2>&1

title New-Chat 네트워크 진단 도구

cls
echo ========================================
echo New-Chat 네트워크 진단 도구
echo ========================================
echo.

echo [1단계] 네트워크 인터페이스 정보 확인 중...
echo.
ipconfig | findstr /i "IPv4"
echo.

echo [2단계] 서버 포트 상태 확인 중...
echo.
netstat -ano | findstr :3000
if errorlevel 1 (
    echo [경고] 포트 3000을 사용하는 프로세스가 없습니다.
    echo [정보] 서버가 실행 중이지 않을 수 있습니다.
) else (
    echo [성공] 포트 3000이 사용 중입니다.
)
echo.

echo [3단계] 방화벽 규칙 확인 중...
echo.
netsh advfirewall firewall show rule name="New-Chat Port 3000" >nul 2>&1
if errorlevel 1 (
    echo [경고] 방화벽 규칙이 설정되어 있지 않습니다.
    echo [해결] setup-firewall.bat를 관리자 권한으로 실행하세요.
) else (
    echo [성공] 방화벽 규칙이 설정되어 있습니다.
    netsh advfirewall firewall show rule name="New-Chat Port 3000"
)
echo.

echo [4단계] 로컬 IP 주소 추출 중...
echo.
set "MAIN_IP="
set "OTHER_IPS="

for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /i "IPv4"') do (
    set "IP=%%a"
    set "IP=!IP: =!"
    if not "!IP!"=="" (
        echo [발견] 로컬 IP: !IP!
        REM 192.168.x.x를 우선 선택
        echo !IP! | findstr /R "^192\.168\." >nul
        if not errorlevel 1 (
            if "!MAIN_IP!"=="" set "MAIN_IP=!IP!"
        ) else (
            REM 10.x.x.x를 다음 우선순위로
            echo !IP! | findstr /R "^10\." >nul
            if not errorlevel 1 (
                if "!MAIN_IP!"=="" set "MAIN_IP=!IP!"
            ) else (
                REM 172.17.x.x는 Docker/VPN일 수 있음
                echo !IP! | findstr /R "^172\.17\." >nul
                if not errorlevel 1 (
                    set "OTHER_IPS=!OTHER_IPS! !IP!"
                ) else (
                    if "!MAIN_IP!"=="" set "MAIN_IP=!IP!"
                )
            )
        )
    )
)
echo.

if not "!MAIN_IP!"=="" (
    echo ========================================
    echo [권장] 다른 컴퓨터에서 접속할 IP 주소:
    echo ========================================
    echo http://!MAIN_IP!:3000
    echo.
) else (
    echo [경고] 권장 IP 주소를 찾을 수 없습니다.
    echo.
)

if not "!OTHER_IPS!"=="" (
    echo [참고] 다음 IP는 Docker/VPN일 수 있어 다른 컴퓨터 접속에 부적합할 수 있습니다:
    for %%i in (!OTHER_IPS!) do (
        echo   - http://%%i:3000
    )
    echo.
)

echo [5단계] 서버 연결 테스트 중...
echo.
echo [정보] localhost:3000 연결 테스트...
powershell -Command "try { $response = Invoke-WebRequest -Uri 'http://localhost:3000' -TimeoutSec 3 -UseBasicParsing; Write-Host '[성공] 서버가 정상적으로 응답합니다.' } catch { Write-Host '[실패] 서버에 연결할 수 없습니다. 서버가 실행 중인지 확인하세요.' }"
echo.

echo ========================================
echo 진단 완료
echo ========================================
echo.
echo [다른 컴퓨터에서 접속 방법]
echo.
if not "!MAIN_IP!"=="" (
    echo [같은 네트워크 접속]
    echo 1. 다른 컴퓨터를 서버와 같은 Wi-Fi/네트워크에 연결
    echo 2. 다른 컴퓨터의 IP가 %MAIN_IP:~0,10%x로 시작하는지 확인
    echo 3. 브라우저에서 http://!MAIN_IP!:3000 접속
    echo.
    echo [다른 네트워크 접속]
    echo 1. 라우터에서 포트 포워딩 설정 (포트 3000 ^-^> !MAIN_IP!:3000)
    echo 2. 공인 IP로 접속 (서버 시작 시 표시되는 공인 IP 사용)
    echo 3. PORT-FORWARDING-GUIDE.md 파일 참고
    echo.
) else (
    echo 1. 서버 컴퓨터와 같은 Wi-Fi/네트워크에 연결
    echo 2. 위에 표시된 로컬 IP 주소로 접속
    echo 3. 방화벽이 설정되어 있는지 확인 (setup-firewall.bat 실행)
    echo 4. 다른 네트워크에서 접속하려면 PORT-FORWARDING-GUIDE.md 참고
    echo.
)
echo [참고] TROUBLESHOOTING.md 파일에서 문제 해결 방법 확인
echo.
pause

