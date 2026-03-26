@echo off
setlocal enabledelayedexpansion

title New-Chat 방화벽 설정

chcp 65001 >nul 2>&1

cls
echo ========================================
echo New-Chat 방화벽 포트 열기
echo ========================================
echo.
echo 이 스크립트는 Windows 방화벽에서 포트 3000을 열어줍니다.
echo.
echo [주의] 관리자 권한이 필요합니다.
echo.

pause

echo.
echo 포트 3000을 인바운드 규칙에 추가 중...
echo.

REM 관리자 권한 확인
net session >nul 2>&1
if errorlevel 1 (
    echo [오류] 관리자 권한이 필요합니다.
    echo [안내] 이 파일을 우클릭하여 "관리자 권한으로 실행"을 선택하세요.
    echo.
    pause
    exit /b 1
)

REM 기존 규칙 확인
netsh advfirewall firewall show rule name="New-Chat Port 3000" >nul 2>&1
if errorlevel 1 (
    REM 규칙이 없으면 추가
    echo 인바운드 규칙 추가 중...
    netsh advfirewall firewall add rule name="New-Chat Port 3000" dir=in action=allow protocol=TCP localport=3000 >nul 2>&1
    if errorlevel 1 (
        echo [오류] 방화벽 규칙 추가 실패
        echo.
        pause
        exit /b 1
    ) else (
        echo [성공] 인바운드 규칙이 추가되었습니다.
    )
) else (
    echo [정보] 방화벽 규칙이 이미 존재합니다.
)

echo.
echo 아웃바운드 규칙 추가 중...
netsh advfirewall firewall show rule name="New-Chat Port 3000 Outbound" >nul 2>&1
if errorlevel 1 (
    netsh advfirewall firewall add rule name="New-Chat Port 3000 Outbound" dir=out action=allow protocol=TCP localport=3000 >nul 2>&1
    if errorlevel 1 (
        echo [경고] 아웃바운드 규칙 추가 실패
    ) else (
        echo [성공] 아웃바운드 규칙이 추가되었습니다.
    )
) else (
    echo [정보] 아웃바운드 규칙이 이미 존재합니다.
)

echo.
echo ========================================
echo 방화벽 설정 완료
echo ========================================
echo.
echo 이제 다른 컴퓨터에서 접속할 수 있습니다.
echo.
pause

