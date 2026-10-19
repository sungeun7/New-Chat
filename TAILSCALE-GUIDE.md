# TailScale 사용 가이드

TailScale을 사용하면 포트 포워딩 없이도 외부 네트워크에서 서버에 접속할 수 있습니다.

## TailScale이란?

TailScale은 WireGuard 기반의 Mesh VPN 서비스로, 여러 기기를 하나의 가상 네트워크로 연결합니다. 각 기기에 고유한 IP 주소(`100.x.x.x`)를 할당하여, 인터넷 어디서든 안전하게 접속할 수 있습니다.

## 장점

- ✅ **포트 포워딩 불필요**: 라우터 설정 없이도 외부 접속 가능
- ✅ **보안**: 모든 연결이 암호화됨
- ✅ **간편한 설정**: 설치만 하면 자동으로 네트워크 구성
- ✅ **무료 플랜 제공**: 개인 사용자에게 충분한 기능 제공

## 설치 방법

### 1. 서버 컴퓨터에 TailScale 설치

1. [TailScale 다운로드 페이지](https://tailscale.com/download)에서 Windows용 설치 파일 다운로드
2. 설치 파일 실행 및 설치
3. TailScale 앱 실행
4. Google, Microsoft, GitHub 등 계정으로 로그인
5. 연결 상태가 "Connected"인지 확인

### 2. 클라이언트 컴퓨터에 TailScale 설치

1. 같은 방법으로 TailScale 설치
2. **같은 계정**으로 로그인
3. 연결 상태 확인

## 서버 설정

### 자동 감지 (권장)

서버가 자동으로 TailScale IP(`100.x.x.x`)를 감지하여 사용합니다. 별도 설정이 필요 없습니다.

### 수동 설정

`external-access-config.json` 파일을 수정:

```json
{
  "forcePublicIP": false,
  "publicIPOverride": "",
  "allowLocalFallback": true,
  "useTailScale": true
}
```

- `useTailScale: true`: TailScale IP 자동 사용 (기본값)
- `useTailScale: false`: TailScale IP 사용 안 함

## 접속 방법

### 1. TailScale IP 확인

서버를 시작하면 콘솔에 TailScale IP가 표시됩니다:

```
📍 접속 주소:
   - 🔷 TailScale: http://100.x.x.x:3000 [권장 - 외부 접속용]
```

또는 `check-tailscale.bat` 스크립트를 실행하여 확인:

```batch
check-tailscale.bat
```

### 2. 클라이언트에서 접속

1. 클라이언트 컴퓨터에서 TailScale이 실행 중인지 확인
2. 브라우저에서 `http://[TailScale IP]:3000` 접속
   - 예: `http://100.64.1.2:3000`

## 문제 해결

### TailScale IP가 감지되지 않음

1. **TailScale 설치 확인**
   ```batch
   check-tailscale.bat
   ```

2. **TailScale 실행 확인**
   - Windows 작업 표시줄에서 TailScale 아이콘 확인
   - TailScale 앱을 열어 연결 상태 확인

3. **네트워크 인터페이스 확인**
   ```batch
   ipconfig
   ```
   - `100.x.x.x` 형식의 IP 주소가 있는지 확인

### 다른 컴퓨터에서 접속 안 됨

1. **같은 계정으로 로그인 확인**
   - 서버와 클라이언트 모두 같은 TailScale 계정 사용 필요

2. **TailScale 연결 상태 확인**
   - 서버: TailScale 앱에서 "Connected" 상태 확인
   - 클라이언트: TailScale 앱에서 "Connected" 상태 확인

3. **방화벽 확인**
   - `setup-firewall.bat` 실행하여 포트 3000 허용 확인

4. **서버 실행 확인**
   - 서버가 실행 중인지 확인
   - `check-network.bat`로 서버 상태 확인

### TailScale IP가 표시되지 않음

1. **서버 재시작**
   - 서버를 종료하고 다시 시작
   - TailScale이 실행 중인 상태에서 서버 시작

2. **네트워크 인터페이스 확인**
   ```batch
   ipconfig | findstr "100\."
   ```
   - TailScale IP가 있는지 확인

3. **수동 설정**
   - `external-access-config.json`에서 `useTailScale: true` 확인

## 참고 사항

- TailScale IP는 `100.x.x.x` 형식입니다
- 서버와 클라이언트 모두 TailScale이 실행 중이어야 접속 가능합니다
- TailScale을 사용하면 포트 포워딩이 필요 없습니다
- 무료 플랜은 최대 3~20대의 기기를 연결할 수 있습니다 (플랜에 따라 다름)

## 관련 파일

- `check-tailscale.bat`: TailScale 연결 상태 확인
- `external-access-config.json`: TailScale 사용 설정
- `check-network.bat`: 네트워크 상태 진단
- `setup-firewall.bat`: 방화벽 설정

## 추가 정보

- [TailScale 공식 문서](https://tailscale.com/kb/)
- [TailScale 다운로드](https://tailscale.com/download)



