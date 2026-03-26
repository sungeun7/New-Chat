# New-Chat (채팅 및 파일 전송 프로그램)

카카오톡처럼 사용할 수 있는 실시간 채팅 및 파일 전송 데스크톱 애플리케이션입니다.

## 기능

- ✅ 데스크톱 애플리케이션 (Electron 기반)
- ✅ 실시간 채팅 (WebSocket 기반)
- ✅ 파일 업로드 및 다운로드
- ✅ 사용자 목록 표시
- ✅ 사용자 입장/퇴장 알림
- ✅ 모던하고 반응형 UI
- ✅ 독립 실행형 프로그램 (설치 파일 생성 가능)

## 필수 요구사항

- Node.js (버전 14 이상 권장)
  - **자동 설치 지원**: `install.bat` 실행 시 Node.js가 없으면 자동으로 설치됩니다
  - 수동 설치: [Node.js 다운로드](https://nodejs.org/)
  - 설치 확인: `node --version` 명령어로 확인

- TailScale (선택사항, 외부 접속용)
  - **자동 설치 지원**: `install.bat` 실행 시 TailScale 설치 옵션이 제공됩니다
  - 또는 `install-tailscale.bat` 파일을 실행하여 수동 설치
  - TailScale을 사용하면 포트 포워딩 없이 외부 네트워크에서 접속 가능

## 설치 방법

### Windows 사용자 (권장)

#### 데스크톱 앱으로 실행 (카카오톡처럼)

1. 프로젝트 클론 또는 다운로드
2. `install.bat` 파일을 더블클릭하여 실행
   - Node.js가 설치되어 있지 않으면 자동으로 다운로드 및 설치됩니다
   - TailScale 설치 옵션이 제공됩니다 (외부 접속용, 선택사항)
   - 설치 과정에서 관리자 권한이 필요할 수 있습니다
3. 설치 완료 후 `run.bat` 파일을 더블클릭하여 프로그램 실행

또는 명령어로 실행:
```bash
npm start
```

#### 웹 브라우저로 실행

1. `install.bat` 실행 후
2. `start.bat` 파일을 더블클릭하여 웹 브라우저에서 실행

**참고**: 배치 파일(`.bat`)이 한글이 깨져 보인다면, 파일을 UTF-8 인코딩으로 다시 저장하세요. (VS Code에서 우측 하단 인코딩 선택 → "UTF-8" 또는 "UTF-8 with BOM" 선택)

### Mac/Linux 사용자 또는 수동 설치

1. 프로젝트 클론 또는 다운로드
2. 터미널에서 다음 명령어 실행:
```bash
npm install
```

또는 `install.sh` 스크립트 실행:
```bash
chmod +x install.sh
./install.sh
```

## 실행 방법

### Windows 사용자 (권장)

`start.bat` 파일을 더블클릭하여 실행

### Mac/Linux 사용자 또는 수동 실행

```bash
npm start
```

또는 `start.sh` 스크립트 실행:
```bash
chmod +x start.sh
./start.sh
```

서버가 시작되면 브라우저에서 접속하세요:
- **로컬 접속**: `http://localhost:3000`
- **네트워크 접속**: 서버 실행 시 콘솔에 표시되는 네트워크 IP 주소 사용
  - 예: `http://192.168.0.23:3000`

### 네트워크 접속 설정

서버 실행 시 콘솔에 다음과 같이 표시됩니다:
```
📍 접속 주소:
   - 로컬: http://localhost:3000
   - 네트워크: http://192.168.0.23:3000

💡 다른 컴퓨터에서 접속하려면: http://192.168.0.23:3000
```

**다른 컴퓨터에서 접속하려면:**
1. 서버 컴퓨터와 같은 네트워크(Wi-Fi/유선)에 연결
2. 브라우저에서 표시된 네트워크 IP 주소로 접속

**특정 IP 주소로 설정하려면:**
- 환경 변수 사용: `HOST=192.168.0.23 npm start`
- 또는 `server.js` 파일에서 `HOST` 변수 수정

**방화벽 설정:**
- Windows 방화벽에서 포트 3000을 열어야 네트워크 접속이 가능합니다
- `setup-firewall.bat` 파일을 **관리자 권한으로 실행**하여 자동 설정
- 또는 수동 설정: 제어판 > Windows Defender 방화벽 > 고급 설정 > 인바운드 규칙 > 새 규칙 > 포트 > TCP > 3000 허용

**다른 네트워크에서 접속하기:**

**방법 1: TailScale 사용 (권장 - 포트 포워딩 불필요)**
- TailScale을 사용하면 포트 포워딩 없이도 외부 네트워크에서 접속 가능합니다
- **자동 설치**: `install.bat` 실행 시 TailScale 설치 옵션 선택
- 또는 `install-tailscale.bat` 파일을 실행하여 수동 설치
- 서버와 클라이언트 모두 TailScale을 설치하고 같은 계정으로 로그인
- 서버가 자동으로 TailScale IP(`100.x.x.x`)를 감지하여 사용
- **`check-tailscale.bat`** 파일을 실행하여 TailScale 연결 상태 확인
- 자세한 설정 방법은 **[TAILSCALE-GUIDE.md](TAILSCALE-GUIDE.md)** 파일을 참고하세요

**방법 2: 포트 포워딩 (라우터 설정 필요)**
- 같은 네트워크에서는 `http://192.168.0.23:3000`으로 접속 가능
- 다른 네트워크(인터넷)에서 접속하려면 라우터 포트 포워딩 설정이 필요합니다
- **`setup-port-forwarding.bat`** 또는 **`open-public-port.bat`** 파일을 실행하여 설정 정보 확인 및 방화벽 설정
- 자세한 설정 방법은 **[PORT-FORWARDING-GUIDE.md](PORT-FORWARDING-GUIDE.md)** 파일을 참고하세요

**다른 컴퓨터에서 접속이 안 되는 경우:**
1. **네트워크 진단 도구 실행:**
   - `check-network.bat` 파일을 실행하여 네트워크 상태 확인
   - 서버 포트, 방화벽 규칙, 로컬 IP 주소 자동 확인

2. **연결 테스트:**
   - `test-connection.bat [서버IP]` 실행
   - 예: `test-connection.bat 192.168.0.23`
   - 예: `test-connection.bat localhost`

3. **방화벽 설정:**
   - `setup-firewall.bat` 파일을 **관리자 권한으로 실행**
   - Windows 방화벽에서 포트 3000 허용 확인

4. **같은 네트워크 확인:**
   - 서버 컴퓨터와 같은 Wi-Fi/유선 네트워크에 연결되어 있는지 확인
   - 서버 시작 시 표시되는 네트워크 IP 주소 사용

5. **TailScale 사용 (외부 접속 권장):**
   - `check-tailscale.bat` 파일을 실행하여 TailScale 연결 상태 확인
   - TailScale을 사용하면 포트 포워딩 없이도 외부 접속 가능
   - 자세한 내용은 **[TAILSCALE-GUIDE.md](TAILSCALE-GUIDE.md)** 참고

**다른 컴퓨터에서 Electron 앱 실행 시 서버 주소 설정:**
- **자동 감지** (기본값): 같은 네트워크면 로컬 IP, 아니면 공인 IP 자동 사용
- **수동 설정**: `setup-server-ip.bat` 파일 실행하여 서버 IP 주소 지정
  - 예: `192.168.0.23` (같은 네트워크)
  - 예: `59.10.19.231` (다른 네트워크, 포트 포워딩 필요)
- 설정 파일: `config.json` 파일에서 직접 수정 가능

개발 모드로 실행하려면:
```bash
npm run dev
```

## 사용 방법

1. 브라우저에서 `http://localhost:3000` 접속
2. 사용자 이름을 입력하고 "설정" 버튼 클릭
3. 채팅 메시지 입력 후 "전송" 버튼 클릭 또는 Enter 키
4. 파일 전송: "📎 파일 첨부" 버튼을 클릭하여 파일 선택
5. 선택한 파일은 자동으로 업로드되고 모든 사용자에게 알림이 전송됩니다

## 기술 스택

- **Desktop App**: Electron
- **Backend**: Node.js, Express, Socket.io
- **Frontend**: HTML, CSS, JavaScript
- **File Upload**: Multer
- **Real-time Communication**: WebSocket (Socket.io)

## 실행 파일 빌드

독립 실행형 프로그램(.exe)을 만들려면:

```bash
# Windows 실행 파일 빌드
npm run build-win

# Mac 실행 파일 빌드
npm run build-mac

# Linux 실행 파일 빌드
npm run build-linux
```

빌드된 파일은 `dist` 폴더에 생성됩니다.

## 파일 구조

```
New-Chat/
├── main.js            # Electron 메인 프로세스
├── server.js          # 서버 메인 파일
├── package.json       # 프로젝트 설정 및 의존성
├── install.bat         # Windows 설치 스크립트 (Node.js + TailScale 옵션)
├── install-tailscale.bat # TailScale 자동 설치 스크립트
├── run.bat             # Windows 데스크톱 앱 실행 스크립트
├── start.bat           # Windows 웹 브라우저 실행 스크립트
├── install.sh          # Mac/Linux 설치 스크립트
├── start.sh            # Mac/Linux 실행 스크립트
├── assets/            # 앱 아이콘 및 리소스
├── public/            # 클라이언트 파일
│   ├── index.html     # 메인 HTML
│   ├── style.css      # 스타일시트
│   └── script.js      # 클라이언트 JavaScript
├── uploads/           # 업로드된 파일 저장 디렉토리 (자동 생성)
└── README.md          # 프로젝트 설명서
```

## 주의사항

- 파일 크기 제한: 50MB
- 업로드된 파일은 `uploads/` 디렉토리에 저장됩니다
- 여러 사용자가 동시에 사용할 수 있습니다

## 라이선스

MIT

