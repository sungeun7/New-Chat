@echo off
setlocal enabledelayedexpansion

REM 오류 발생해도 계속 실행
set "ERROR_OCCURRED=0"

REM 창 제목
title TailScale 자동 설치 프로그램

REM UTF-8 설정
chcp 65001 >nul 2>&1

REM 즉시 화면 표시
cls
echo ========================================
echo TailScale 자동 설치 프로그램
echo ========================================
echo.
echo TailScale은 VPN 서비스를 통해 포트 포워딩 없이
echo 외부 네트워크에서도 접속할 수 있게 해주는 프로그램입니다.
echo.
echo 이 프로그램은 TailScale을 자동으로 다운로드하고 설치합니다.
echo.

REM 관리자 권한 확인
net session >nul 2>&1
if errorlevel 1 (
    echo [경고] 관리자 권한이 필요합니다.
    echo [정보] 이 스크립트를 관리자 권한으로 실행하세요.
    echo.
    echo [정보] 마우스 우클릭 -^> "관리자 권한으로 실행" 선택
    echo.
    pause
    exit /b 1
)

REM 로그 파일
set "LOG_FILE=%~dp0install-tailscale.log"
echo [%date% %time%] TailScale installation started > "%LOG_FILE%" 2>&1

echo [단계 1/4] TailScale 설치 상태 확인 중...
echo.

REM TailScale 설치 확인
where tailscale >nul 2>&1
if not errorlevel 1 (
    echo [정보] TailScale이 이미 설치되어 있습니다.
    echo.
    tailscale version >> "%LOG_FILE%" 2>&1
    echo [정보] 설치된 버전:
    tailscale version 2>&1 | findstr /i "version"
    echo.
    echo [정보] TailScale 상태 확인 중...
    tailscale status >> "%LOG_FILE%" 2>&1
    echo.
    echo [선택] TailScale이 이미 설치되어 있습니다.
    echo [선택] 다음 중 하나를 선택하세요:
    echo   1. 재설치 (기존 설치 제거 후 재설치)
    echo   2. 상태 확인만 수행
    echo   3. 종료
    echo.
    set /p "CHOICE=선택 (1-3): "
    
    if "!CHOICE!"=="1" (
        echo.
        echo [정보] 기존 TailScale 제거 중...
        echo [%date% %time%] Uninstalling existing TailScale >> "%LOG_FILE%" 2>&1
        
        REM TailScale 서비스 중지
        sc stop TailscaleNodeService >nul 2>&1
        timeout /t 2 >nul
        
        REM TailScale 제거 (MSI 기반 설치인 경우)
        wmic product where "name like 'Tailscale%%'" call uninstall /nointeractive >> "%LOG_FILE%" 2>&1
        
        REM 또는 winget으로 제거 시도
        winget uninstall Tailscale.Tailscale --silent >> "%LOG_FILE%" 2>&1
        
        timeout /t 3 >nul
        echo [정보] 기존 설치 제거 완료
        echo.
    ) else if "!CHOICE!"=="2" (
        echo.
        echo [정보] TailScale 상태 확인:
        tailscale status
        echo.
        echo [정보] TailScale 연결 상태:
        tailscale status 2>&1 | findstr /i "Logged in\|Not logged in" || echo "   상태 확인 불가"
        echo.
        pause
        exit /b 0
    ) else (
        echo [정보] 종료합니다.
        exit /b 0
    )
)

REM TailScale 설치 경로 확인
set "TAILSCALE_INSTALLER=%TEMP%\tailscale-installer.msi"
set "TAILSCALE_URL=https://pkgs.tailscale.com/stable/tailscale-setup-latest-amd64.msi"

echo [단계 2/4] TailScale 설치 프로그램 다운로드 중...
echo [정보] 이 작업은 몇 분 정도 걸릴 수 있습니다...
echo [정보] 다운로드 URL: %TAILSCALE_URL%
echo.

echo [%date% %time%] Downloading TailScale installer >> "%LOG_FILE%" 2>&1

REM PowerShell을 사용하여 다운로드
set "PS_SCRIPT=%TEMP%\download-tailscale.ps1"

echo $ErrorActionPreference = 'Stop' > "%PS_SCRIPT%"
echo $url = '%TAILSCALE_URL%' >> "%PS_SCRIPT%"
echo $outFile = '%TAILSCALE_INSTALLER%' >> "%PS_SCRIPT%"
echo [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 >> "%PS_SCRIPT%"
echo try { >> "%PS_SCRIPT%"
echo     $ProgressPreference = 'SilentlyContinue' >> "%PS_SCRIPT%"
echo     Write-Host "다운로드 시작..." >> "%PS_SCRIPT%"
echo     Invoke-WebRequest -Uri $url -OutFile $outFile -UseBasicParsing -ErrorAction Stop >> "%PS_SCRIPT%"
echo     Write-Host "다운로드 완료!" >> "%PS_SCRIPT%"
echo } catch { >> "%PS_SCRIPT%"
echo     Write-Host "다운로드 실패: $($_.Exception.Message)" >> "%PS_SCRIPT%"
echo     exit 1 >> "%PS_SCRIPT%"
echo } >> "%PS_SCRIPT%"

powershell -NoProfile -ExecutionPolicy Bypass -File "%PS_SCRIPT%"
if errorlevel 1 (
    echo [오류] TailScale 설치 프로그램 다운로드에 실패했습니다.
    echo [%date% %time%] Download failed >> "%LOG_FILE%" 2>&1
    del "%PS_SCRIPT%" >nul 2>&1
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

del "%PS_SCRIPT%" >nul 2>&1

if not exist "%TAILSCALE_INSTALLER%" (
    echo [오류] TailScale 설치 프로그램 파일을 찾을 수 없습니다.
    echo [%date% %time%] Installer file not found >> "%LOG_FILE%" 2>&1
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

echo [성공] 다운로드 완료!
echo.

echo [단계 3/4] TailScale 설치 중... (약 1-2분 소요)
echo [정보] 설치 창이 나타날 수 있습니다.
echo.

echo [%date% %time%] Installing TailScale >> "%LOG_FILE%" 2>&1

REM MSI 설치 (자동 설치 모드)
start /wait msiexec /i "%TAILSCALE_INSTALLER%" /quiet /norestart /L*v "%TEMP%\tailscale-install.log"

if errorlevel 1 (
    echo [경고] 자동 설치에 실패했습니다. 수동 설치를 시도합니다.
    echo [정보] 설치 창이 나타나면 "다음" 버튼을 클릭하여 설치를 완료하세요.
    echo.
    start /wait msiexec /i "%TAILSCALE_INSTALLER%"
)

REM 설치 파일 삭제
timeout /t 2 >nul
del "%TAILSCALE_INSTALLER%" >nul 2>&1

echo.
echo [정보] TailScale 설치가 완료되었습니다.
echo [정보] PATH 환경 변수를 업데이트 중...
echo.

REM PATH 업데이트
set "TAILSCALE_PATH=C:\Program Files\Tailscale"
if exist "!TAILSCALE_PATH!\tailscale.exe" (
    set "PATH=!PATH!;!TAILSCALE_PATH!"
    powershell -NoProfile -Command "$tailscalePath = '!TAILSCALE_PATH!'; $currentPath = [Environment]::GetEnvironmentVariable('Path', 'User'); if ($currentPath -notlike ('*' + $tailscalePath + '*')) { [Environment]::SetEnvironmentVariable('Path', $currentPath + ';' + $tailscalePath, 'User') }" >nul 2>&1
)

timeout /t 3 >nul

echo [단계 4/4] TailScale 설치 확인 중...
echo.

REM TailScale 설치 확인
set "TAILSCALE_FOUND=0"

REM 직접 경로로 확인
if exist "!TAILSCALE_PATH!\tailscale.exe" (
    set "TAILSCALE_FOUND=1"
    echo [성공] TailScale 설치 확인 완료!
    echo [정보] 설치 경로: !TAILSCALE_PATH!
    echo.
) else (
    REM PATH에서 찾기
    where tailscale >nul 2>&1
    if not errorlevel 1 (
        set "TAILSCALE_FOUND=1"
        echo [성공] TailScale 설치 확인 완료!
        echo.
    )
)

if "!TAILSCALE_FOUND!"=="0" (
    echo [경고] TailScale이 설치되었지만 경로를 찾을 수 없습니다.
    echo [정보] 설치를 계속 진행합니다. (재부팅 후 인식될 수 있습니다)
    echo.
)

echo ========================================
echo [성공] TailScale 설치가 완료되었습니다!
echo ========================================
echo.
echo [다음 단계]
echo 1. TailScale 앱을 실행하세요
echo 2. TailScale 계정으로 로그인하세요
echo    (계정이 없으면 https://tailscale.com 에서 무료로 가입)
echo 3. 로그인 후 서버를 재시작하세요
echo 4. 서버가 자동으로 TailScale IP를 감지합니다
echo.
echo [정보] TailScale 상태 확인:
echo   - check-tailscale.bat 파일 실행
echo   - 또는 명령어: tailscale status
echo.
echo [정보] TailScale 가이드:
echo   - TAILSCALE-GUIDE.md 파일 참고
echo.

echo [%date% %time%] TailScale installation completed >> "%LOG_FILE%" 2>&1

:error_exit
if "!ERROR_OCCURRED!"=="1" (
    echo.
    echo ========================================
    echo [오류] 오류 발생
    echo ========================================
    echo.
    echo [정보] 자세한 오류 내용은 install-tailscale.log 파일을 확인하세요.
    echo [정보] 로그 파일 위치: %LOG_FILE%
    echo.
    echo [수동 설치 방법]
    echo 1. 다음 링크에서 TailScale을 다운로드하세요:
    echo    https://tailscale.com/download/windows
    echo 2. 다운로드한 파일을 실행하여 설치하세요
    echo 3. 설치 완료 후 TailScale 앱을 실행하여 로그인하세요
    echo.
)

:end
echo.
if "!ERROR_OCCURRED!"=="1" (
    echo [오류] 설치 중 오류가 발생했습니다.
    echo [정보] install-tailscale.log 파일을 확인하세요.
    echo.
) else (
    echo [성공] TailScale 설치가 완료되었습니다.
    echo.
)
echo [정보] 아무 키나 누르면 종료합니다...
pause
exit /b 0

