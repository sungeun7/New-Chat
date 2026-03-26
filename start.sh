#!/bin/bash

echo "========================================"
echo "채팅 및 파일 전송 프로그램 시작"
echo "========================================"
echo ""

if [ ! -d "node_modules" ]; then
    echo "[오류] node_modules 폴더가 없습니다."
    echo "먼저 다음 명령어를 실행하여 의존성을 설치하세요:"
    echo "  npm install"
    exit 1
fi

echo "서버를 시작합니다..."
echo "브라우저에서 http://localhost:3000 으로 접속하세요."
echo ""
echo "종료하려면 Ctrl+C를 누르세요."
echo ""

npm start

