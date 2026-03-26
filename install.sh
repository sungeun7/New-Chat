#!/bin/bash

echo "========================================"
echo "채팅 및 파일 전송 프로그램 설치"
echo "========================================"
echo ""

# Node.js 확인
if ! command -v node &> /dev/null; then
    echo "[오류] Node.js가 설치되어 있지 않습니다."
    echo "Node.js를 설치해주세요: https://nodejs.org/"
    exit 1
fi

echo "Node.js 확인 완료!"
echo ""
echo "npm 패키지 설치 중..."
npm install

if [ $? -eq 0 ]; then
    echo ""
    echo "========================================"
    echo "설치가 완료되었습니다!"
    echo "========================================"
    echo ""
    echo "프로그램을 실행하려면 다음 명령어를 입력하세요:"
    echo "  npm start"
    echo ""
else
    echo ""
    echo "[오류] 설치 중 문제가 발생했습니다."
    echo ""
    exit 1
fi

