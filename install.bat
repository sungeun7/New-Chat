@echo off
setlocal enabledelayedexpansion

REM 오류 발생해도 계속 실행
set "ERROR_OCCURRED=0"

REM 창 제목
title New-Chat 설치 프로그램

REM UTF-8 설정
chcp 65001 >nul 2>&1

REM 즉시 화면 표시
cls
echo ========================================
echo New-Chat 프로그램 설치
echo ========================================
echo.
echo 오류 발생 시 install.log 파일을 확인하세요.
echo.

REM 로그 파일
set "LOG_FILE=%~dp0install.log"
echo [%date% %time%] Installation started > "%LOG_FILE%" 2>&1

echo [단계 1/4] Node.js 확인 중...
where node >nul 2>&1
if errorlevel 1 goto :install_nodejs

echo [정보] Node.js가 이미 설치되어 있습니다.
echo.
goto :install_packages

:install_nodejs
echo [알림] Node.js가 설치되어 있지 않습니다.
echo [알림] Node.js를 자동으로 설치합니다...
echo.
echo [%date% %time%] Node.js auto-install started >> "%LOG_FILE%" 2>&1

REM 아키텍처 확인
set "ARCH=x64"
if "%PROCESSOR_ARCHITECTURE%"=="x86" set "ARCH=x86"
if "%PROCESSOR_ARCHITEW6432%"=="AMD64" set "ARCH=x64"

echo [정보] 시스템 아키텍처: !ARCH!

set "NODE_VERSION=v20.11.0"
set "INSTALLER_PATH=%TEMP%\nodejs-installer.msi"

echo [정보] Node.js 버전: %NODE_VERSION%
echo.
echo [단계 2/4] Node.js 설치 프로그램 다운로드 중...
echo [정보] 이 작업은 몇 분 정도 걸릴 수 있습니다...
echo.

set "PS_SCRIPT=%TEMP%\download-nodejs.ps1"

echo $ErrorActionPreference = 'Stop' > "%PS_SCRIPT%"
echo $nodeVersion = '%NODE_VERSION%' >> "%PS_SCRIPT%"
echo $arch = '!ARCH!' >> "%PS_SCRIPT%"
echo $installerPath = '%INSTALLER_PATH%' >> "%PS_SCRIPT%"
echo if ([string]::IsNullOrEmpty($arch)) { $arch = 'x64' } >> "%PS_SCRIPT%"
echo $nodeUrl = "https://nodejs.org/dist/$nodeVersion/node-$nodeVersion-$arch.msi" >> "%PS_SCRIPT%"
echo Write-Host "다운로드 URL: $nodeUrl" >> "%PS_SCRIPT%"
echo [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 >> "%PS_SCRIPT%"
echo try { >> "%PS_SCRIPT%"
echo     $ProgressPreference = 'SilentlyContinue' >> "%PS_SCRIPT%"
echo     Invoke-WebRequest -Uri $nodeUrl -OutFile $installerPath -UseBasicParsing -ErrorAction Stop >> "%PS_SCRIPT%"
echo     Write-Host "다운로드 완료!" >> "%PS_SCRIPT%"
echo } catch { >> "%PS_SCRIPT%"
echo     Write-Host "다운로드 실패: $($_.Exception.Message)" >> "%PS_SCRIPT%"
echo     exit 1 >> "%PS_SCRIPT%"
echo } >> "%PS_SCRIPT%"

if not exist "%PS_SCRIPT%" (
    echo [오류] PowerShell 스크립트 파일 생성 실패
    echo [%date% %time%] PowerShell script creation failed >> "%LOG_FILE%" 2>&1
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

echo [정보] PowerShell 스크립트 실행 중...
powershell -NoProfile -ExecutionPolicy Bypass -File "%PS_SCRIPT%"
if errorlevel 1 (
    echo [오류] PowerShell 스크립트 실행 실패
    echo [%date% %time%] PowerShell script execution failed >> "%LOG_FILE%" 2>&1
    set "ERROR_OCCURRED=1"
    del "%PS_SCRIPT%" >nul 2>&1
    goto :install_error
)

del "%PS_SCRIPT%" >nul 2>&1

if not exist "%INSTALLER_PATH%" (
    :install_error
    echo.
    echo [오류] Node.js 설치 프로그램 다운로드에 실패했습니다.
    echo [%date% %time%] Node.js download failed >> "%LOG_FILE%" 2>&1
    echo.
    echo 가능한 원인:
    echo 1. 인터넷 연결 문제
    echo 2. 방화벽 또는 프록시 설정
    echo 3. Node.js 다운로드 서버 접근 불가
    echo.
    echo 수동 설치 방법:
    echo 1. 다음 링크에서 Node.js를 다운로드하세요: https://nodejs.org/
    echo 2. LTS 버전을 선택하여 설치하세요
    echo 3. 설치 완료 후 이 스크립트를 다시 실행하세요
    echo.
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

echo.
echo [단계 3/4] Node.js 설치 중... (약 1-2분 소요)
echo [정보] 관리자 권한이 필요할 수 있습니다.
echo.
echo [%date% %time%] Node.js installation started >> "%LOG_FILE%" 2>&1

start /wait msiexec /i "%INSTALLER_PATH%" /quiet /norestart

timeout /t 2 >nul
del "%INSTALLER_PATH%" >nul 2>&1

echo.
echo [정보] Node.js 설치가 완료되었습니다.
echo [정보] PATH 환경 변수를 업데이트 중...
echo.

REM Node.js 경로 찾기
set "NODE_PATH=!ProgramFiles!\nodejs"
if exist "!ProgramFiles(x86)!\nodejs\node.exe" set "NODE_PATH=!ProgramFiles(x86)!\nodejs"

REM 현재 세션 PATH에 추가
set "PATH=!PATH!;!NODE_PATH!"

REM 시스템 PATH 업데이트 (User 환경 변수)
powershell -NoProfile -Command "$nodePath = '!NODE_PATH!'; $currentPath = [Environment]::GetEnvironmentVariable('Path', 'User'); if ($currentPath -notlike ('*' + $nodePath + '*')) { [Environment]::SetEnvironmentVariable('Path', $currentPath + ';' + $nodePath, 'User') }" >nul 2>&1

REM 시스템 PATH 업데이트 (Machine 환경 변수 - 관리자 권한 필요)
powershell -NoProfile -Command "$nodePath = '!NODE_PATH!'; $currentPath = [Environment]::GetEnvironmentVariable('Path', 'Machine'); if ($currentPath -and $currentPath -notlike ('*' + $nodePath + '*')) { try { [Environment]::SetEnvironmentVariable('Path', $currentPath + ';' + $nodePath, 'Machine') } catch {} }" >nul 2>&1

REM PATH 다시 로드 (현재 세션)
call refreshenv >nul 2>&1
if errorlevel 1 (
    REM refreshenv가 없으면 수동으로 PATH 다시 설정
    for /f "tokens=*" %%p in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path', 'User')"') do set "USER_PATH=%%p"
    for /f "tokens=*" %%p in ('powershell -NoProfile -Command "[Environment]::GetEnvironmentVariable('Path', 'Machine')"') do set "MACHINE_PATH=%%p"
    set "PATH=!MACHINE_PATH!;!USER_PATH!"
)

timeout /t 3 >nul

REM Node.js 확인 (여러 방법 시도)
set "NODE_VER="

REM 직접 경로로 버전 확인 시도
if exist "!NODE_PATH!\node.exe" (
    "!NODE_PATH!\node.exe" --version >"%TEMP%\nodever.txt" 2>&1
    if exist "%TEMP%\nodever.txt" (
        for /f "tokens=*" %%i in ('type "%TEMP%\nodever.txt"') do (
            set "LINE=%%i"
            if not "!LINE!"=="" (
                if not "!LINE:node --version=!"=="!LINE!" (
                    REM 오류 메시지가 아닌 경우만
                    set "NODE_VER=!LINE!"
                ) else if not "!LINE:operable=!"=="!LINE!" (
                    REM 오류 메시지 무시
                ) else if not "!LINE:not recognized=!"=="!LINE!" (
                    REM 오류 메시지 무시
                ) else if "!LINE:~0,1!"=="v" (
                    REM v로 시작하면 버전
                    set "NODE_VER=!LINE!"
                )
            )
        )
        del "%TEMP%\nodever.txt" >nul 2>&1
    )
)

REM 직접 경로로 실패하면 PATH에서 찾기
if "!NODE_VER!"=="" (
    where node >nul 2>&1
    if not errorlevel 1 (
        node --version >"%TEMP%\nodever.txt" 2>&1
        if exist "%TEMP%\nodever.txt" (
            for /f "tokens=*" %%i in ('type "%TEMP%\nodever.txt"') do (
                set "LINE=%%i"
                if not "!LINE!"=="" (
                    if "!LINE:~0,1!"=="v" (
                        set "NODE_VER=!LINE!"
                    )
                )
            )
            del "%TEMP%\nodever.txt" >nul 2>&1
        )
    )
)

REM 결과 표시
if not "!NODE_VER!"=="" (
    echo [성공] Node.js 설치 확인 완료!
    echo [정보] 설치된 버전: !NODE_VER!
    echo [%date% %time%] Node.js installation completed - Version: !NODE_VER! >> "%LOG_FILE%" 2>&1
    echo.
    REM 버전이 확인되었으면 파일 존재 확인도 성공한 것으로 간주
    goto :node_verified
)

REM 버전 확인 실패 시 파일 존재 확인
if exist "!NODE_PATH!\node.exe" (
    echo [정보] Node.js 설치 완료 (버전 확인 불가, 파일은 존재함)
    echo [정보] 설치된 경로: !NODE_PATH!
    echo [%date% %time%] Node.js installation completed - File exists but version check failed >> "%LOG_FILE%" 2>&1
    echo.
    echo [경고] Node.js가 설치되었지만 현재 세션에서 인식되지 않을 수 있습니다.
    echo [정보] 설치를 계속 진행합니다. (Node.js는 설치되었지만 PATH 인식이 지연될 수 있습니다)
    echo.
    goto :node_verified
) else (
    REM 파일이 없으면 경로 다시 확인
    set "NODE_PATH=!ProgramFiles!\nodejs"
    if exist "!NODE_PATH!\node.exe" (
        echo [정보] Node.js 설치 완료 (경로: !NODE_PATH!)
        echo [%date% %time%] Node.js installation completed - Path: !NODE_PATH! >> "%LOG_FILE%" 2>&1
        echo.
        goto :node_verified
    )

    if exist "!ProgramFiles(x86)!\nodejs\node.exe" (
        set "NODE_PATH=!ProgramFiles(x86)!\nodejs"
        echo [정보] Node.js 설치 완료 (경로: !NODE_PATH!)
        echo [%date% %time%] Node.js installation completed - Path: !NODE_PATH! >> "%LOG_FILE%" 2>&1
        echo.
        goto :node_verified
    )

    echo [경고] Node.js가 설치되었지만 파일을 찾을 수 없습니다.
    echo [정보] 설치 경로 확인 중...
    echo [정보] 일반적인 설치 경로:
    echo   - !ProgramFiles!\nodejs
    echo   - !ProgramFiles(x86)!\nodejs
    echo [%date% %time%] Node.js installation warning - File not found >> "%LOG_FILE%" 2>&1
    echo.
    echo [정보] Node.js가 설치되었지만 경로를 찾을 수 없습니다.
    echo [정보] 설치를 계속 진행합니다. (npm이 PATH에 등록되어 있을 수 있음)
    echo.
)

:node_verified

REM TailScale 설치 옵션
echo.
echo ========================================
echo TailScale 설치 옵션
echo ========================================
echo.
echo TailScale은 VPN 서비스를 통해 포트 포워딩 없이
echo 외부 네트워크에서도 접속할 수 있게 해주는 프로그램입니다.
echo.
echo [선택] TailScale을 설치하시겠습니까?
echo   1. 예, TailScale 설치 (권장)
echo   2. 아니오, 나중에 설치
echo   3. 이미 설치되어 있음
echo.
set /p "TAILSCALE_CHOICE=선택 (1-3, 기본값: 2): "

if "!TAILSCALE_CHOICE!"=="" set "TAILSCALE_CHOICE=2"

if "!TAILSCALE_CHOICE!"=="1" (
    echo.
    echo [정보] TailScale 설치를 시작합니다...
    echo [정보] 관리자 권한이 필요할 수 있습니다.
    echo.
    call "%~dp0install-tailscale.bat"
    if errorlevel 1 (
        echo [경고] TailScale 설치에 실패했습니다.
        echo [정보] 나중에 install-tailscale.bat를 실행하여 수동으로 설치할 수 있습니다.
        echo.
    ) else (
        echo [성공] TailScale 설치가 완료되었습니다!
        echo.
    )
) else if "!TAILSCALE_CHOICE!"=="3" (
    echo.
    echo [정보] TailScale 설치 상태 확인 중...
    where tailscale >nul 2>&1
    if not errorlevel 1 (
        echo [정보] TailScale이 설치되어 있습니다.
        tailscale version 2>&1 | findstr /i "version" || echo [정보] 버전 확인 불가
    ) else (
        echo [경고] TailScale을 찾을 수 없습니다.
        echo [정보] install-tailscale.bat를 실행하여 설치하세요.
    )
    echo.
)

:install_packages
echo [성공] Node.js 확인 완료!
echo.

REM Node.js 경로 확인 (이미 설치된 경우)
if not defined NODE_PATH (
    set "NODE_PATH=!ProgramFiles!\nodejs"
    if exist "!ProgramFiles(x86)!\nodejs\node.exe" set "NODE_PATH=!ProgramFiles(x86)!\nodejs"
)

REM npm 경로 확인 및 설정
REM 항상 Node.js 설치 경로에서 직접 npm 사용 (로컬 node_modules 의존성 방지)
echo [정보] npm 경로 확인 중...
echo [정보] Node.js 경로: !NODE_PATH!

REM Node.js 설치 경로에서 npm 찾기 (항상 절대 경로로 사용)
set "NPM_CMD="

if exist "!NODE_PATH!\npm.cmd" (
    set "NPM_CMD=!NODE_PATH!\npm.cmd"
    echo [정보] npm.cmd를 찾았습니다: !NPM_CMD!
) else if exist "!NODE_PATH!\npm" (
    set "NPM_CMD=!NODE_PATH!\npm"
    echo [정보] npm을 찾았습니다: !NPM_CMD!
) else (
    REM PATH에서 npm의 절대 경로 찾기
    where npm >"%TEMP%\npmwhere.txt" 2>&1
    if exist "%TEMP%\npmwhere.txt" (
        for /f "tokens=*" %%i in ('type "%TEMP%\npmwhere.txt"') do (
            set "NPM_PATH=%%i"
            if not "!NPM_PATH!"=="" (
                REM 절대 경로인 경우 그대로 사용
                if "!NPM_PATH:~1,2!"==":\" (
                    set "NPM_CMD=!NPM_PATH!"
                    echo [정보] npm을 PATH에서 찾았습니다: !NPM_CMD!
                    goto :npm_found
                )
            )
        )
        del "%TEMP%\npmwhere.txt" >nul 2>&1
    )

    :npm_found
    if "!NPM_CMD!"=="" (
        echo [오류] npm을 찾을 수 없습니다.
        echo [정보] Node.js 설치 경로 확인: !NODE_PATH!
        echo [정보] 해당 경로의 파일 목록 확인 중...
        dir "!NODE_PATH!" 2>&1 | findstr /i "npm" >nul
        if errorlevel 1 (
            echo [오류] Node.js 설치 디렉토리에 npm 파일이 없습니다.
            echo [정보] Node.js 재설치가 필요할 수 있습니다.
            set "ERROR_OCCURRED=1"
            goto :error_exit
        ) else (
            echo [정보] npm 파일이 있지만 이름이 다를 수 있습니다.
            echo [정보] Node.js 재설치를 권장합니다.
            set "ERROR_OCCURRED=1"
            goto :error_exit
        )
    )
)

REM npm 경로 최종 확인
if "!NPM_CMD!"=="" (
    echo [오류] npm 명령어를 찾을 수 없습니다.
    echo [정보] Node.js가 제대로 설치되지 않았을 수 있습니다.
    echo [정보] Node.js를 재설치한 후 다시 시도하세요.
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

REM npm이 상대 경로("npm")인 경우 절대 경로로 변환
if "!NPM_CMD!"=="npm" (
    REM Node.js 설치 경로의 npm.cmd 사용
    if exist "!NODE_PATH!\npm.cmd" (
        set "NPM_CMD=!NODE_PATH!\npm.cmd"
        echo [정보] npm을 절대 경로로 변경: !NPM_CMD!
    ) else if exist "!NODE_PATH!\npm" (
        set "NPM_CMD=!NODE_PATH!\npm"
        echo [정보] npm을 절대 경로로 변경: !NPM_CMD!
    ) else (
        echo [경고] npm이 상대 경로로 설정되었지만 Node.js 설치 경로에서 찾을 수 없습니다.
        echo [경고] 로컬 node_modules를 찾을 수 없을 수 있습니다.
    )
)

echo [정보] npm 사용 경로: !NPM_CMD!
echo [정보] npm 명령어가 준비되었습니다.
echo.

echo [단계 4/4] npm 패키지 설치 중...
echo [%date% %time%] npm package installation started >> "%LOG_FILE%" 2>&1
call "%NPM_CMD%" install >> "%LOG_FILE%" 2>&1

if errorlevel 1 (
    echo [오류] npm 패키지 설치 중 문제가 발생했습니다.
    echo [%date% %time%] npm package installation failed >> "%LOG_FILE%" 2>&1
    set "ERROR_OCCURRED=1"
    goto :error_exit
)

echo.
echo [정보] Electron 설치 중...
echo [%date% %time%] Electron installation started >> "%LOG_FILE%" 2>&1
call "%NPM_CMD%" install electron electron-builder --save-dev >> "%LOG_FILE%" 2>&1

if errorlevel 1 (
    echo.
    echo [오류] 설치 중 문제가 발생했습니다.
    echo [%date% %time%] Installation failed >> "%LOG_FILE%" 2>&1
    set "ERROR_OCCURRED=1"
    goto :error_exit
) else (
    echo.
    echo ========================================
    echo [성공] 설치가 완료되었습니다!
    echo ========================================
    echo.
    echo [정보] 프로그램을 실행하려면 run.bat를 실행하거나
    echo [정보] 다음 명령어를 입력하세요: npm start
    echo.
    echo [참고] 웹 브라우저로 실행하려면 start.bat를 사용하세요
    echo.
    echo [참고] TailScale 설치:
    echo   - TailScale이 설치되지 않았다면 install-tailscale.bat를 실행하세요
    echo   - TailScale을 사용하면 포트 포워딩 없이 외부 접속이 가능합니다
    echo.
    echo [%date% %time%] Installation completed successfully >> "%LOG_FILE%" 2>&1
)

:error_exit
if "!ERROR_OCCURRED!"=="1" (
    echo.
    echo ========================================
    echo [오류] 오류 발생
    echo ========================================
    echo.
    echo [정보] 자세한 오류 내용은 install.log 파일을 확인하세요.
    echo [정보] 로그 파일 위치: %LOG_FILE%
    echo.
)

:end
echo.
if "!ERROR_OCCURRED!"=="1" (
    echo [오류] 설치 중 오류가 발생했습니다.
    echo [정보] install.log 파일을 확인하세요.
    echo.
) else (
    echo [성공] 설치가 완료되었습니다.
    echo.
)
echo [정보] 아무 키나 누르면 종료합니다...
pause
exit /b 0
