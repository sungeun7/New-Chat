const { app, BrowserWindow, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

// 개발 모드에서 CSP 보안 경고 억제
// 참고: 프로덕션 빌드에서는 자동으로 경고가 나타나지 않습니다
if (process.env.NODE_ENV !== 'production') {
  // 콘솔 경고 필터링
  const originalConsoleWarn = console.warn;
  console.warn = function(...args) {
    const message = args.join(' ');
    // Electron CSP 경고 필터링
    if (message.includes('Electron Security Warning') &&
        message.includes('Content-Security-Policy')) {
      return; // 경고 무시
    }
    originalConsoleWarn.apply(console, args);
  };

  // 환경 변수로도 설정
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
}

let mainWindow;
let serverProcess;

// 포트 3000 사용 중인 프로세스 종료
function killPortProcess(port, callback) {
  if (process.platform === 'win32') {
    const { exec } = require('child_process');
    const execOptions = {
      windowsHide: true, // CMD 창 숨기기
      shell: false
    };
    // 포트를 사용하는 프로세스 찾기 및 종료
    exec(`netstat -ano | findstr :${port}`, execOptions, (error, stdout, stderr) => {
      if (stdout && stdout.trim()) {
        const lines = stdout.trim().split('\n');
        const pids = new Set();
        lines.forEach(line => {
          const parts = line.trim().split(/\s+/);
          if (parts.length > 0) {
            const pid = parts[parts.length - 1];
            if (pid && !isNaN(pid) && pid !== '0') {
              // 현재 프로세스는 제외
              if (parseInt(pid) !== process.pid) {
                pids.add(pid);
              }
            }
          }
        });

        if (pids.size > 0) {
          console.log(`포트 ${port}를 사용하는 프로세스 종료 중... (${pids.size}개)`);
          let killCount = 0;
          const totalPids = pids.size;

          pids.forEach(pid => {
            exec(`taskkill /F /PID ${pid}`, execOptions, (err) => {
              killCount++;
              if (err && !err.message.includes('프로세스를 찾을 수 없습니다') && !err.message.includes('not found')) {
                console.log(`프로세스 ${pid} 종료 실패 (이미 종료되었을 수 있음)`);
              }

              // 모든 프로세스 종료 시도 완료 후 콜백
              if (killCount === totalPids) {
                // 프로세스 종료 대기 (1초로 증가하여 안정성 향상)
                setTimeout(callback, 1000);
              }
            });
          });
        } else {
          callback();
        }
      } else {
        // 포트를 사용하는 프로세스가 없음
        callback();
      }
    });
  } else {
    // Linux/Mac
    const { exec } = require('child_process');
    exec(`lsof -ti:${port} | xargs -r kill -9 2>/dev/null`, () => {
      // 약간의 대기 후 콜백
      setTimeout(callback, 500);
    });
  }
}

// 서버 시작 함수
function startServer() {
  const serverPath = path.join(__dirname, 'server.js');
  const serverFile = path.basename(serverPath);

  // 먼저 포트 3000 사용 중인 프로세스 종료
  killPortProcess(3000, () => {
    // Windows에서 서버를 독립적인 프로세스로 실행 (부모 프로세스 종료 시에도 계속 실행)
    const isWindows = process.platform === 'win32';

    if (isWindows) {
      // Windows: 백그라운드에서 실행 (CMD 창 없이)
      const { spawn } = require('child_process');
      serverProcess = spawn('node', [serverPath], {
        cwd: __dirname,
        stdio: ['ignore', 'ignore', 'ignore'], // 출력 숨기기
        detached: true,
        shell: false,
        windowsHide: true, // Windows에서 창 숨기기
        windowsVerbatimArguments: false
      });

      serverProcess.on('error', (err) => {
        console.error('❌ 서버 시작 오류:', err.message || err);
        console.error('\n해결 방법:');
        console.error('1. Node.js가 설치되어 있는지 확인: node --version');
        console.error('2. server.js 파일이 존재하는지 확인');
        console.error('3. 포트 3000이 사용 중인지 확인: netstat -ano | findstr :3000');
        console.error('4. 관리자 권한으로 실행 시도');
      });

      serverProcess.on('exit', (code) => {
        if (code !== 0 && code !== null) {
          console.log(`서버 프로세스 종료: ${code}`);
        }
      });

      // 부모 프로세스와 분리
      if (serverProcess.pid) {
        serverProcess.unref();
        console.log('✅ 서버가 백그라운드에서 시작되었습니다.');
        console.log(`   서버 프로세스 ID: ${serverProcess.pid}`);
        console.log('서버 준비 대기 중... (7초 후 연결 확인)');

        // 서버 프로세스가 실제로 실행 중인지 확인
        setTimeout(() => {
          try {
            // Windows에서 프로세스 확인
            const { exec } = require('child_process');
            exec(`tasklist /FI "PID eq ${serverProcess.pid}"`, { windowsHide: true }, (error, stdout) => {
              if (stdout && stdout.includes('node.exe')) {
                console.log(`✅ 서버 프로세스 실행 확인됨 (PID: ${serverProcess.pid})`);
              } else {
                console.log(`⚠️ 서버 프로세스를 찾을 수 없습니다 (PID: ${serverProcess.pid})`);
                console.log('   서버가 시작되지 않았을 수 있습니다.');
              }
            });
          } catch (err) {
            // 프로세스 확인 실패는 무시
          }
        }, 2000);
      } else {
        console.error('❌ 서버 프로세스를 시작할 수 없습니다.');
      }
    } else {
      // Linux/Mac: detached 프로세스로 실행
      const spawnOptions = {
        cwd: __dirname,
        stdio: 'inherit',
        detached: true
      };

      serverProcess = spawn('node', [serverPath], spawnOptions);

      // 부모 프로세스와 분리
      if (serverProcess.pid) {
        serverProcess.unref();
      }

      serverProcess.on('error', (err) => {
        console.error('❌ 서버 시작 오류:', err.message || err);
        console.error('\n해결 방법:');
        console.error('1. Node.js가 설치되어 있는지 확인: node --version');
        console.error('2. server.js 파일이 존재하는지 확인');
        console.error('3. 포트 3000이 사용 중인지 확인: lsof -i :3000');
        console.error('4. 관리자 권한으로 실행 시도');
      });

      serverProcess.on('exit', (code) => {
        console.log(`서버 프로세스 종료: ${code}`);
      });
    }
  });
}

// 앱 창 생성
function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');

  const windowOptions = {
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
      // 개발 모드에서 CSP 경고 억제 (프로덕션 빌드에서는 자동으로 경고가 나타나지 않음)
      experimentalFeatures: false
    },
    titleBarStyle: 'default',
    show: false // 준비될 때까지 숨김
  };

  // 아이콘 파일이 있으면 설정
  if (fs.existsSync(iconPath)) {
    windowOptions.icon = iconPath;
  }

  mainWindow = new BrowserWindow(windowOptions);

  // 개발 모드에서 CSP 경고 억제
  if (process.env.NODE_ENV !== 'production') {
    // 콘솔 메시지 필터링 (더 강력한 필터링)
    mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
      // Electron CSP 경고 필터링
      if (message && typeof message === 'string' && (
          message.includes('Electron Security Warning') ||
          message.includes('Content-Security-Policy') ||
          message.includes('Insecure Content-Security-Policy') ||
          message.includes('unsafe-eval') ||
          message.includes('warnAboutInsecureCSP')
        )) {
        // 경고 무시 (이벤트를 막을 수는 없지만 로그만 필터링)
        return;
      }
    });

    // 페이지 로드 후 클라이언트 측에서도 경고 필터링
    mainWindow.webContents.on('did-finish-load', () => {
      mainWindow.webContents.executeJavaScript(`
        (function() {
          const originalWarn = console.warn;
          const originalError = console.error;
          console.warn = function(...args) {
            const msg = args.join(' ');
            if (msg.includes('Electron Security Warning') ||
                msg.includes('Content-Security-Policy') ||
                msg.includes('Insecure Content-Security-Policy')) {
              return; // 경고 무시
            }
            originalWarn.apply(console, args);
          };
          console.error = function(...args) {
            const msg = args.join(' ');
            if (msg.includes('Electron Security Warning') ||
                msg.includes('Content-Security-Policy') ||
                msg.includes('Insecure Content-Security-Policy')) {
              return; // 경고 무시
            }
            originalError.apply(console, args);
          };
        })();
      `).catch(() => {
        // 스크립트 주입 실패는 무시
      });
    });
  }

  // 서버 주소 설정 파일 읽기
  const configPath = path.join(__dirname, 'config.json');
  let serverConfig = {
    serverIP: '',
    serverPort: 3000,
    autoDetect: true,
    publicIP: '59.10.19.231',
    localIP: '192.168.0.23'
  };

  // 설정 파일이 있으면 읽기
  if (fs.existsSync(configPath)) {
    try {
      let configData = fs.readFileSync(configPath, 'utf8');
      // BOM(Byte Order Mark) 제거
      if (configData.charCodeAt(0) === 0xFEFF) {
        configData = configData.slice(1);
      }
      // 앞뒤 공백 제거
      configData = configData.trim();
      serverConfig = { ...serverConfig, ...JSON.parse(configData) };
      console.log('✅ 설정 파일 로드:', serverConfig);
    } catch (err) {
      console.log('⚠️ 설정 파일 읽기 실패, 기본값 사용:', err.message);
      // 오류 발생 시 기본 설정으로 파일 재생성
      try {
        fs.writeFileSync(configPath, JSON.stringify(serverConfig, null, 2), 'utf8');
        console.log('✅ 기본 설정 파일 재생성:', configPath);
      } catch (writeErr) {
        console.log('⚠️ 설정 파일 재생성 실패:', writeErr.message);
      }
    }
  } else {
    // 설정 파일이 없으면 생성
    try {
      fs.writeFileSync(configPath, JSON.stringify(serverConfig, null, 2), 'utf8');
      console.log('✅ 기본 설정 파일 생성:', configPath);
    } catch (err) {
      console.log('⚠️ 설정 파일 생성 실패:', err.message);
    }
  }

  const serverPort = serverConfig.serverPort || 3000;
  const localIP = serverConfig.localIP || '192.168.0.23';
  const publicIP = serverConfig.publicIP || '59.10.19.231';

  // 설정 파일에 서버 IP가 지정되어 있으면 우선 사용
  let targetServerIP = serverConfig.serverIP;

  // 자동 감지가 활성화되어 있고 서버 IP가 지정되지 않은 경우
  if (serverConfig.autoDetect && !targetServerIP) {
    targetServerIP = null; // 자동 감지
  }

  const localURL = `http://${localIP}:${serverPort}`;
  const publicURL = `http://${publicIP}:${serverPort}`;

  // 네트워크 인터페이스 확인 (같은 네트워크 감지용)
  const os = require('os');
  const networkInterfaces = os.networkInterfaces();
  let isSameNetwork = false;
  let clientHasTailScale = false; // 클라이언트가 TailScale을 사용하는지 확인 (서버 IP 결정용 아님)

  // 현재 컴퓨터의 IP 주소 확인
  for (const name of Object.keys(networkInterfaces)) {
    for (const iface of networkInterfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        const addr = iface.address;

        // TailScale IP (100.x.x.x) 감지 (클라이언트가 TailScale 사용 중인지 확인용)
        if (addr.startsWith('100.')) {
          clientHasTailScale = true;
          console.log(`🔷 클라이언트 TailScale IP 감지: ${addr} (서버 IP 결정에는 사용하지 않음)`);
        }
        // 192.168.0.x 네트워크에 있으면 같은 네트워크
        else if (addr.startsWith('192.168.0.')) {
          isSameNetwork = true;
          console.log(`✅ 같은 네트워크 감지: ${addr}`);
        }
      }
    }
  }

  // 서버의 TailScale IP 정보 파일 확인 (서버가 시작되면 생성됨)
  const tailScaleInfoPath = path.join(__dirname, 'tailscale-info.json');
  let serverTailScaleIP = null;
  if (fs.existsSync(tailScaleInfoPath)) {
    try {
      const tailScaleInfo = JSON.parse(fs.readFileSync(tailScaleInfoPath, 'utf8'));
      if (tailScaleInfo.tailScaleIP && tailScaleInfo.tailScaleIP.startsWith('100.')) {
        serverTailScaleIP = tailScaleInfo.tailScaleIP;
        console.log(`🔷 서버의 TailScale IP 확인 (파일에서): ${serverTailScaleIP}:${serverPort}`);
        // 클라이언트가 TailScale을 사용 중이면 TailScale IP를 최우선으로 사용
        if (clientHasTailScale && !targetServerIP && serverConfig.autoDetect) {
          ipList = [serverTailScaleIP];
          console.log(`🔷 TailScale IP 우선 사용 (파일에서): ${serverTailScaleIP}:${serverPort}`);
        }
      }
    } catch (err) {
      console.log('⚠️ TailScale IP 정보 파일 읽기 실패:', err.message);
    }
  }

  // 서버 IP가 지정되어 있으면 해당 IP와 localhost 모두 시도
  let ipList = [];
  if (targetServerIP) {
    // localhost가 지정된 경우 localhost만 시도
    if (targetServerIP === 'localhost' || targetServerIP === '127.0.0.1') {
      ipList = ['localhost', '127.0.0.1'];
      console.log(`🌐 설정 파일에서 지정된 서버 IP 사용: localhost`);
    } else {
      // 다른 IP가 지정된 경우 해당 IP만 사용 (localhost 제외)
      ipList = [targetServerIP];
      console.log(`🌐 설정 파일에서 지정된 서버 IP 사용: ${targetServerIP}`);
    }
  } else {
    // 자동 감지: 서버의 TailScale IP가 있으면 최우선 사용
    if (serverTailScaleIP) {
      ipList = [serverTailScaleIP];
      console.log(`🔷 TailScale IP 우선 사용: ${serverTailScaleIP}:${serverPort}`);
    } else {
      // TailScale IP가 없으면 기존 로직 사용
      // 클라이언트가 TailScale을 사용 중이면 로컬 IP도 시도 목록에 추가
      if (clientHasTailScale) {
        ipList = localIP ? [localIP, publicIP] : [publicIP];
        console.log(`🌐 자동 감지 - 접속 시도 IP 목록: ${ipList.join(', ')}`);
        console.log(`💡 클라이언트가 TailScale을 사용 중이므로 서버의 TailScale IP를 확인합니다.`);
      } else {
        ipList = isSameNetwork ? [localIP, publicIP] : [publicIP];
        console.log(`🌐 자동 감지 - 접속 시도 IP 목록: ${ipList.join(', ')}`);
      }
    }
  }

  // 창을 먼저 표시하고 즉시 오류 페이지 표시 (서버 확인 중)
  mainWindow.show();

  // 로딩 페이지 HTML 생성 및 표시
  const loadingHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>New-Chat 연결 중...</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, sans-serif;
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      flex-direction: column;
    }
    .container {
      text-align: center;
      background: rgba(255,255,255,0.1);
      padding: 40px;
      border-radius: 20px;
      backdrop-filter: blur(10px);
    }
    h1 { margin: 0 0 20px 0; font-size: 32px; }
    .spinner {
      border: 4px solid rgba(255,255,255,0.3);
      border-top: 4px solid white;
      border-radius: 50%;
      width: 50px;
      height: 50px;
      animation: spin 1s linear infinite;
      margin: 20px auto;
    }
    @keyframes spin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    p { margin: 10px 0; font-size: 16px; }
  </style>
</head>
<body>
  <div class="container">
    <h1>New-Chat</h1>
    <div class="spinner"></div>
    <p>서버에 연결하는 중...</p>
    <p style="font-size: 14px; opacity: 0.8;">잠시만 기다려주세요</p>
  </div>
</body>
</html>`;

  // 임시 HTML 파일 생성
  const tempLoadingPath = path.join(__dirname, 'temp-loading.html');
  try {
    fs.writeFileSync(tempLoadingPath, loadingHTML, 'utf8');
    mainWindow.loadFile(tempLoadingPath);
  } catch (err) {
    console.error('로딩 페이지 생성 실패:', err);
    // 실패 시 about:blank 사용 후 JavaScript로 주입
    mainWindow.loadURL('about:blank');
    mainWindow.webContents.once('did-finish-load', () => {
      mainWindow.webContents.executeJavaScript(`
        document.documentElement.innerHTML = ${JSON.stringify(loadingHTML)};
      `).catch(() => {});
    });
  }

  let retryCount = 0;
  const maxRetries = 3; // 각 IP에 대한 재시도 횟수
  const maxTotalRetries = 10; // 전체 최대 재시도 횟수 (무한 루프 방지)
  let totalRetryCount = 0; // 전체 재시도 횟수
  let currentIPIndex = 0; // 현재 시도 중인 IP 인덱스
  let isCheckingServer = false; // 서버 확인 중 플래그 (중복 호출 방지)

  const checkServer = (ipToCheck) => {
    // 이미 확인 중이면 무시
    if (isCheckingServer && ipToCheck !== serverTailScaleIP) {
      return;
    }
    isCheckingServer = true;
    const http = require('http');

    const options = {
      hostname: ipToCheck,
      port: serverPort,
      path: '/',
      method: 'GET',
      timeout: 10000, // 타임아웃 증가 (10초)
      family: 4 // IPv4 강제
    };

    const req = http.request(options, (res) => {
      isCheckingServer = false; // 확인 완료
      // 서버가 준비되었으면 서버 정보 확인 (TailScale IP 확인)
      if (res.statusCode === 200 && !targetServerIP && serverConfig.autoDetect) {
        // 서버 정보 API 호출하여 TailScale IP 확인
        const infoOptions = {
          hostname: ipToCheck,
          port: serverPort,
          path: '/api/server-info',
          method: 'GET',
          timeout: 3000,
          family: 4
        };

        const infoReq = http.request(infoOptions, (infoRes) => {
          let infoData = '';
          infoRes.on('data', (chunk) => { infoData += chunk; });
          infoRes.on('end', () => {
            try {
              const serverInfo = JSON.parse(infoData);
              if (serverInfo.isTailScale && serverInfo.localIP && serverInfo.localIP.startsWith('100.')) {
                console.log(`🔷 서버의 TailScale IP 확인: ${serverInfo.localIP}:${serverPort}`);
                const tailScaleURL = `http://${serverInfo.localIP}:${serverPort}`;
                console.log(`🔷 TailScale IP로 접속: ${tailScaleURL}`);
                setTimeout(() => {
                  mainWindow.loadURL(tailScaleURL);
                  console.log(`✅ TailScale IP로 페이지 로드 완료: ${tailScaleURL}`);
                }, 500);
                return;
              }
            } catch (err) {
              console.log('⚠️ 서버 정보 파싱 실패:', err.message);
            }

            // TailScale IP가 없으면 현재 IP로 접속
            const successURL = `http://${ipToCheck}:${serverPort}`;
            console.log(`✅ 서버 연결 확인 완료: ${successURL}`);
            setTimeout(() => {
              mainWindow.loadURL(successURL);
              console.log(`✅ 페이지 로드 완료: ${successURL}`);
            }, 1000);
          });
        });

        infoReq.on('error', () => {
          // API 호출 실패 시 현재 IP로 접속
          const successURL = `http://${ipToCheck}:${serverPort}`;
          console.log(`✅ 서버 연결 확인 완료: ${successURL}`);
          setTimeout(() => {
            mainWindow.loadURL(successURL);
            console.log(`✅ 페이지 로드 완료: ${successURL}`);
          }, 1000);
        });

        infoReq.on('timeout', () => {
          infoReq.destroy();
          const successURL = `http://${ipToCheck}:${serverPort}`;
          console.log(`✅ 서버 연결 확인 완료: ${successURL}`);
          setTimeout(() => {
            mainWindow.loadURL(successURL);
            console.log(`✅ 페이지 로드 완료: ${successURL}`);
          }, 1000);
        });

        infoReq.end();
      } else {
        // 서버가 준비되었으면 페이지 로드
        const successURL = `http://${ipToCheck}:${serverPort}`;
        console.log(`✅ 서버 연결 확인 완료: ${successURL}`);

        // 서버가 완전히 준비될 때까지 약간의 대기 시간 추가
        setTimeout(() => {
          mainWindow.loadURL(successURL);
          console.log(`✅ 페이지 로드 완료: ${successURL}`);
        }, 1000); // 1초 대기
      }
    });

    req.on('error', (err) => {
      retryCount++;
      totalRetryCount++;
      console.log(`서버 연결 시도 (${ipToCheck}) ${retryCount}/${maxRetries} 실패: ${err.message}`);

      // TailScale IP로 2번 실패하면 localhost로 전환
      if (ipToCheck.startsWith('100.') && retryCount >= 2 && ipList.includes('localhost') && currentIPIndex === 0) {
        console.log(`🔷 TailScale IP 연결 실패 (${retryCount}회), localhost로 빠른 전환...`);
        isCheckingServer = false;
        currentIPIndex = 1; // localhost로 전환
        retryCount = 0;
        setTimeout(() => {
          checkServer(ipList[currentIPIndex]);
        }, 500);
        return;
      }

      // 전체 최대 재시도 횟수 초과 시 에러 페이지 표시
      if (totalRetryCount >= maxTotalRetries) {
        isCheckingServer = false;
        console.log(`❌ 최대 재시도 횟수(${maxTotalRetries}) 초과. 서버 연결을 포기합니다.`);
        console.log('💡 확인 사항:');
        console.log('   1. 서버가 실행 중인지 확인 (작업 관리자에서 node.exe 확인)');
        console.log('   2. 서버가 192.168.0.23에서 리스닝하는지 확인');
        console.log('   3. 방화벽 설정 확인 (setup-firewall.bat 실행)');
        console.log('   4. localhost로 접속 시도: http://localhost:3000');
        showErrorPage('서버 연결 실패', `서버에 연결할 수 없습니다 (${ipToCheck}:${serverPort}). 서버가 실행 중인지 확인하세요.`);
        return;
      }

      // 마지막 재시도 실패 시 플래그 리셋
      if (retryCount >= maxRetries) {
        isCheckingServer = false;

        // TailScale IP로 실패했고 localhost가 시도 목록에 있으면 localhost로 전환
        if (ipToCheck.startsWith('100.') && ipList.includes('localhost') && currentIPIndex < ipList.length - 1) {
          console.log(`🔷 TailScale IP 연결 실패 (${retryCount}회), localhost로 전환 시도...`);
          currentIPIndex++;
          retryCount = 0;
          setTimeout(() => {
            isCheckingServer = false;
            checkServer(ipList[currentIPIndex]);
          }, 1000);
          return;
        }

        // 서버가 아직 시작 중일 수 있으므로 더 긴 대기 후 마지막 시도 (단, 전체 횟수 제한 내에서만)
        if (totalRetryCount < maxTotalRetries - 1) {
          console.log(`⏳ 서버가 아직 준비되지 않았을 수 있습니다. 5초 후 재시도... (전체 ${totalRetryCount}/${maxTotalRetries})`);
          setTimeout(() => {
            isCheckingServer = false;
            retryCount = 0; // 재시도 카운터 리셋
            checkServer(ipToCheck);
          }, 5000);
        } else {
          // 마지막 시도
          console.log(`⏳ 마지막 시도...`);
          setTimeout(() => {
            isCheckingServer = false;
            retryCount = 0;
            checkServer(ipToCheck);
          }, 5000);
        }
        return;
      }

      // 공인 IP로 접속 실패 시, 서버의 TailScale IP 확인 시도
      if (ipToCheck === publicIP && retryCount === 1 && !targetServerIP && serverConfig.autoDetect) {
        console.log('💡 공인 IP 접속 실패, 서버의 TailScale IP 확인 시도...');
        // 서버 정보 API 호출 시도 (공인 IP와 로컬 IP 모두 시도)
        const http = require('http');
        let apiTryCount = 0;
        const apiIPsToTry = [publicIP];
        if (localIP && localIP !== publicIP) {
          apiIPsToTry.push(localIP);
        }

        let apiCallInProgress = false; // API 호출 중복 방지

        const checkTailScaleAPI = (apiIP, apiIndex = 0) => {
          // 이미 API 호출 중이면 무시
          if (apiCallInProgress && apiIndex === 0) {
            return;
          }
          apiCallInProgress = true;

          const apiOptions = {
            hostname: apiIP,
            port: serverPort,
            path: '/api/server-info',
            method: 'GET',
            timeout: 10000, // 타임아웃 증가
            family: 4
          };

          console.log(`🔍 서버 정보 API 호출 시도: http://${apiIP}:${serverPort}/api/server-info`);

          const apiReq = http.request(apiOptions, (apiRes) => {
            let apiData = '';
            apiRes.on('data', (chunk) => { apiData += chunk; });
            apiRes.on('end', () => {
              apiCallInProgress = false; // API 호출 완료
              try {
                const serverInfo = JSON.parse(apiData);
                console.log('📡 서버 정보 응답:', serverInfo);
                if (serverInfo.isTailScale && serverInfo.localIP && serverInfo.localIP.startsWith('100.')) {
                  console.log(`🔷 서버의 TailScale IP 확인: ${serverInfo.localIP}:${serverPort}`);
                  // TailScale IP로 접속 시도
                  isCheckingServer = false; // 확인 완료
                  checkServer(serverInfo.localIP);
                  return;
                }
              } catch (err) {
                console.log('⚠️ 서버 정보 파싱 실패:', err.message);
              }
              // TailScale IP 확인 실패 시 다음 IP로 시도하거나 재시도 로직 계속
              if (apiIndex < apiIPsToTry.length - 1) {
                console.log(`🔄 다음 IP로 서버 정보 API 호출 시도: ${apiIPsToTry[apiIndex + 1]}`);
                setTimeout(() => checkTailScaleAPI(apiIPsToTry[apiIndex + 1], apiIndex + 1), 1000);
              } else {
                continueRetry();
              }
            });
          });

          apiReq.on('error', (err) => {
            apiTryCount++;
            console.log(`⚠️ 서버 정보 API 호출 실패 (${apiIP}): ${err.message}`);
            // 다음 IP로 시도
            if (apiIndex < apiIPsToTry.length - 1) {
              console.log(`🔄 다음 IP로 서버 정보 API 호출 시도: ${apiIPsToTry[apiIndex + 1]}`);
              setTimeout(() => {
                apiCallInProgress = false; // 다음 호출을 위해 리셋
                checkTailScaleAPI(apiIPsToTry[apiIndex + 1], apiIndex + 1);
              }, 1000);
            } else {
              // 모든 IP 시도 실패 시 재시도 로직 계속
              apiCallInProgress = false;
              continueRetry();
            }
          });

          apiReq.on('timeout', () => {
            apiReq.destroy();
            apiTryCount++;
            console.log(`⚠️ 서버 정보 API 타임아웃 (${apiIP})`);
            // 다음 IP로 시도
            if (apiIndex < apiIPsToTry.length - 1) {
              console.log(`🔄 다음 IP로 서버 정보 API 호출 시도: ${apiIPsToTry[apiIndex + 1]}`);
              setTimeout(() => {
                apiCallInProgress = false; // 다음 호출을 위해 리셋
                checkTailScaleAPI(apiIPsToTry[apiIndex + 1], apiIndex + 1);
              }, 1000);
            } else {
              // 모든 IP 시도 실패 시 재시도 로직 계속
              apiCallInProgress = false;
              continueRetry();
            }
          });

          apiReq.end();
        };

        const continueRetry = () => {
          apiCallInProgress = false; // API 호출 완료
          isCheckingServer = false; // 확인 완료

          // 클라이언트가 TailScale을 사용 중이고 서버의 TailScale IP가 파일에 있으면 직접 시도
          if (clientHasTailScale && serverTailScaleIP) {
            console.log(`🔷 TailScale IP로 직접 접속 시도: ${serverTailScaleIP}`);
            // TailScale IP는 이미 시도했는지 확인
            if (ipToCheck !== serverTailScaleIP && !ipList.includes(serverTailScaleIP)) {
              checkServer(serverTailScaleIP);
              return;
            }
          }

          if (retryCount < maxRetries) {
            setTimeout(() => {
              isCheckingServer = false; // 재시도를 위해 리셋
              checkServer(ipToCheck);
            }, 2000);
          } else {
            currentIPIndex++;
            retryCount = 0;
            if (currentIPIndex < ipList.length) {
              console.log(`다음 IP로 시도: ${ipList[currentIPIndex]}`);
              setTimeout(() => {
                isCheckingServer = false; // 다음 IP 시도를 위해 리셋
                checkServer(ipList[currentIPIndex]);
              }, 1000);
            } else {
              // 모든 IP 시도 실패 시 TailScale IP로 마지막 시도
              if (clientHasTailScale && serverTailScaleIP && ipToCheck !== serverTailScaleIP) {
                console.log(`🔷 모든 IP 시도 실패, TailScale IP로 마지막 시도: ${serverTailScaleIP}`);
                isCheckingServer = false;
                checkServer(serverTailScaleIP);
              } else {
                console.log('⚠️ 모든 IP로 서버 연결 실패');
                console.log('💡 해결 방법:');
                console.log('   1. 서버 컴퓨터에서 TailScale이 실행 중인지 확인');
                console.log('   2. 서버의 TailScale IP 확인: check-tailscale.bat');
                console.log('   3. 클라이언트 컴퓨터에서도 TailScale 설치 및 같은 계정으로 로그인');
                console.log('   4. 서버의 TailScale IP로 직접 접속 시도');
                isCheckingServer = false;
                showErrorPage('서버 연결 실패', '서버에 연결할 수 없습니다. TailScale을 사용하여 접속하세요.');
              }
            }
          }
        };

        checkTailScaleAPI(apiIPsToTry[0], 0);
        return;
      }

      if (retryCount < maxRetries) {
        // 같은 IP로 재시도 (대기 시간 증가 - 서버 시작 대기)
        const retryDelay = retryCount * 2000 + 2000; // 점진적 지연 (2초, 4초, 6초...)
        console.log(`⏳ ${retryDelay/1000}초 후 재시도...`);
        setTimeout(() => {
          isCheckingServer = false; // 재시도를 위해 리셋
          checkServer(ipToCheck);
        }, retryDelay);
      } else {
        // 현재 IP로 실패했으므로 다음 IP 시도
        currentIPIndex++;
        retryCount = 0; // 재시도 카운터 리셋

        if (currentIPIndex < ipList.length) {
          console.log(`다음 IP로 시도: ${ipList[currentIPIndex]}`);
          setTimeout(() => {
            isCheckingServer = false; // 다음 IP 시도를 위해 리셋
            checkServer(ipList[currentIPIndex]);
          }, 1000);
        } else {
          // 모든 IP 시도 실패
          isCheckingServer = false;
          console.log('⚠️ 모든 IP로 서버 연결 실패');
          console.log('💡 해결 방법:');
          console.log('   1. 서버가 실행 중인지 확인:');
          console.log('      - 작업 관리자에서 "node.exe" 프로세스 확인');
          console.log('      - CMD에서 실행: netstat -ano | findstr :3000');
          console.log('   2. 서버가 실제로 시작되었는지 확인:');
          console.log('      - 서버 콘솔 로그 확인');
          console.log('      - 서버가 에러 없이 시작되었는지 확인');
          console.log('   3. 방화벽 설정 확인:');
          console.log('      - setup-firewall.bat 파일을 관리자 권한으로 실행');
          console.log('   4. 직접 브라우저에서 접속 시도:');
          console.log('      - http://localhost:3000');
          console.log('      - http://192.168.0.23:3000');
          showErrorPage('서버 연결 실패', '서버에 연결할 수 없습니다. 서버가 실행 중인지 확인하세요.');
        }
      }
    });

    req.on('timeout', () => {
      req.destroy();
      retryCount++;
      totalRetryCount++;

      // 전체 최대 재시도 횟수 초과 시 에러 페이지 표시
      if (totalRetryCount >= maxTotalRetries) {
        isCheckingServer = false;
        console.log(`❌ 최대 재시도 횟수(${maxTotalRetries}) 초과. 서버 연결을 포기합니다.`);
        console.log('💡 확인 사항:');
        console.log('   1. 서버가 실행 중인지 확인 (작업 관리자에서 node.exe 확인)');
        console.log('   2. 서버가 192.168.0.23에서 리스닝하는지 확인');
        console.log('   3. 방화벽 설정 확인 (setup-firewall.bat 실행)');
        console.log('   4. localhost로 접속 시도: http://localhost:3000');
        showErrorPage('서버 연결 타임아웃', `서버 응답 시간이 초과되었습니다 (${ipToCheck}:${serverPort}). 서버가 실행 중인지 확인하세요.`);
        return;
      }

      // TailScale IP로 2번 실패하면 localhost로 전환
      if (ipToCheck.startsWith('100.') && retryCount >= 2 && ipList.includes('localhost') && currentIPIndex === 0) {
        console.log(`🔷 TailScale IP 연결 실패 (${retryCount}회), localhost로 빠른 전환...`);
        isCheckingServer = false;
        currentIPIndex = 1; // localhost로 전환
        retryCount = 0;
        setTimeout(() => {
          checkServer(ipList[currentIPIndex]);
        }, 500);
        return;
      }

      if (retryCount < maxRetries) {
        // 같은 IP로 재시도 (대기 시간 증가 - 서버 시작 대기)
        const retryDelay = retryCount * 2000 + 2000; // 점진적 지연 (2초, 4초, 6초...)
        console.log(`⏳ ${retryDelay/1000}초 후 재시도...`);
        setTimeout(() => {
          isCheckingServer = false; // 재시도를 위해 리셋
          checkServer(ipToCheck);
        }, retryDelay);
      } else {
        // 현재 IP로 실패했으므로 다음 IP 시도
        currentIPIndex++;
        retryCount = 0; // 재시도 카운터 리셋

        if (currentIPIndex < ipList.length) {
          console.log(`다음 IP로 시도: ${ipList[currentIPIndex]}`);
          setTimeout(() => checkServer(ipList[currentIPIndex]), 1000);
        } else {
          // 모든 IP 시도 실패
          console.log('⚠️ 서버 연결 타임아웃 (모든 IP 시도 실패)');
          console.log('💡 해결 방법:');
          console.log('   1. fix-server-connection.bat 실행하여 문제 진단');
          console.log('   2. 서버가 실행 중인지 확인');
          console.log('   3. 방화벽 설정 확인');
          showErrorPage('서버 연결 타임아웃', '서버 응답 시간이 초과되었습니다. fix-server-connection.bat를 실행하여 문제를 진단하세요.');
        }
      }
    });

    req.end();
  };

  // 오류 페이지 표시 함수
  const showErrorPage = (title, message) => {
    const errorHTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, sans-serif;
      background: #f5f5f5;
      color: #333;
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100vh;
      flex-direction: column;
    }
    .container {
      background: white;
      padding: 40px;
      border-radius: 10px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
      max-width: 600px;
      text-align: center;
    }
    h1 { color: #e74c3c; margin-top: 0; }
    h2 { color: #3498db; }
    ol { text-align: left; line-height: 2; }
    button {
      padding: 12px 30px;
      font-size: 16px;
      margin-top: 20px;
      background: #3498db;
      color: white;
      border: none;
      border-radius: 5px;
      cursor: pointer;
    }
    button:hover { background: #2980b9; }
    small { color: #7f8c8d; }
  </style>
</head>
<body>
  <div class="container">
    <h1>${title}</h1>
    <p style="font-size: 18px; margin: 20px 0;">${message}</p>
    <h2>빠른 해결 방법:</h2>
    <ol>
      <li><strong>자동 진단 실행</strong><br><small>fix-server-connection.bat 파일을 실행하여 문제를 자동으로 진단하세요</small></li>
      <li><strong>서버가 실행 중인지 확인</strong><br><small>작업 관리자에서 "node.exe" 프로세스 확인 또는 CMD에서 "netstat -ano | findstr :3000" 실행</small></li>
      <li><strong>방화벽 설정 확인</strong><br><small>setup-firewall.bat 파일을 관리자 권한으로 실행</small></li>
      <li><strong>네트워크 진단</strong><br><small>check-network.bat 또는 diagnose-connection.bat 실행</small></li>
      <li><strong>서버 재시작</strong><br><small>앱을 완전히 종료한 후 다시 실행</small></li>
    </ol>
    <h2>접속 주소:</h2>
    <ul style="text-align: left;">
      <li><strong>같은 네트워크</strong>: http://192.168.0.23:3000</li>
      <li><strong>다른 네트워크</strong>: http://59.10.19.231:3000<br><small>⚠️ 라우터에서 포트 포워딩 설정 필요</small></li>
      <li><strong>TailScale 사용</strong>: check-tailscale.bat 실행하여 TailScale IP 확인</li>
    </ul>
    <button onclick="location.reload()">새로고침</button>
  </div>
</body>
</html>`;

    // 임시 HTML 파일 생성
    const tempErrorPath = path.join(__dirname, 'temp-error.html');
    try {
      fs.writeFileSync(tempErrorPath, errorHTML, 'utf8');
      mainWindow.loadFile(tempErrorPath);
    } catch (err) {
      console.error('오류 페이지 생성 실패:', err);
      // 실패 시 about:blank 사용 후 JavaScript로 주입
      mainWindow.loadURL('about:blank');
      mainWindow.webContents.once('did-finish-load', () => {
        mainWindow.webContents.executeJavaScript(`
          document.documentElement.innerHTML = ${JSON.stringify(errorHTML)};
        `).catch(() => {});
      });
    }
  };

  // 서버 시작 후 충분한 시간 대기 (서버가 완전히 시작될 때까지)
  // 서버 IP가 지정되어 있으면 더 긴 대기 시간 필요 (서버가 완전히 준비될 때까지)
  const waitTime = targetServerIP ? 20000 : 7000; // 지정된 IP면 20초, 자동 감지면 7초
  console.log(`서버 시작 대기 중... (${waitTime/1000}초 후 연결 확인)`);

  // 자동 감지 모드이고 서버 IP가 지정되지 않은 경우
  if (!targetServerIP && serverConfig.autoDetect) {
    setTimeout(() => {
      // TailScale IP 파일이 있으면 바로 사용 (API 호출 없이)
      if (serverTailScaleIP && clientHasTailScale) {
        console.log(`🔷 TailScale IP 파일에서 확인됨, 바로 접속 시도: ${serverTailScaleIP}:${serverPort}`);
        checkServer(serverTailScaleIP);
        return;
      }

      // 서버의 TailScale IP를 확인하기 위해 API 호출 (로컬 IP 또는 공인 IP로 시도)
      const http = require('http');
      let apiCallInProgress = false; // API 호출 중복 방지
      const maxApiAttempts = 2; // 최대 시도 횟수 감소 (빠른 실패)
      const ipListToTry = []; // 시도할 IP 목록

      // 클라이언트가 TailScale을 사용 중이면 로컬 IP와 공인 IP 모두 시도
      if (clientHasTailScale) {
        // TailScale을 사용 중이면 같은 네트워크가 아니어도 로컬 IP로 시도
        if (localIP) {
          ipListToTry.push(localIP);
          console.log(`🔷 TailScale 사용 중: 로컬 IP 추가 - ${localIP}`);
        }
        if (publicIP && publicIP !== localIP) {
          ipListToTry.push(publicIP);
          console.log(`🔷 TailScale 사용 중: 공인 IP 추가 - ${publicIP}`);
        }
      } else {
        // TailScale을 사용하지 않으면 기존 로직 사용
        ipListToTry.push(isSameNetwork ? localIP : publicIP);
      }

      console.log(`🔍 서버 정보 확인용 IP 목록: ${ipListToTry.join(', ')}`);

      // IP 목록이 비어있으면 기본 IP 사용
      if (ipListToTry.length === 0) {
        console.log('⚠️ 시도할 IP가 없습니다. 기본 IP 사용');
        checkServer(ipList[0]);
        return;
      }

      const checkServerTailScaleIP = (ipToTry, attemptIndex = 0) => {
        // 중복 호출 방지
        if (apiCallInProgress) {
          return;
        }
        apiCallInProgress = true;
        const options = {
          hostname: ipToTry,
          port: serverPort,
          path: '/api/server-info',
          method: 'GET',
          timeout: 8000, // 타임아웃 8초
          family: 4
        };

        console.log(`🔍 서버 정보 확인 시도 (${attemptIndex + 1}/${maxApiAttempts}): http://${ipToTry}:${serverPort}/api/server-info`);

          const req = http.request(options, (res) => {
          let data = '';
          res.on('data', (chunk) => { data += chunk; });
          res.on('end', () => {
            apiCallInProgress = false; // 호출 완료
            try {
              const serverInfo = JSON.parse(data);
              console.log('📡 서버 정보 응답:', serverInfo);

              if (serverInfo.isTailScale && serverInfo.localIP && serverInfo.localIP.startsWith('100.')) {
                console.log(`🔷 서버의 TailScale IP 확인: ${serverInfo.localIP}:${serverPort}`);
                // TailScale IP를 최우선으로 사용
                checkServer(serverInfo.localIP);
              } else {
                // TailScale IP가 없으면 다음 IP로 시도하거나 기본 IP 사용
                if (attemptIndex < ipListToTry.length - 1) {
                  console.log(`🔄 다음 IP로 시도: ${ipListToTry[attemptIndex + 1]}`);
                  setTimeout(() => checkServerTailScaleIP(ipListToTry[attemptIndex + 1], attemptIndex + 1), 1000);
                } else {
                  console.log('ℹ️ 서버에 TailScale IP가 없습니다. 기본 IP 사용');
                  checkServer(ipList[0]);
                }
              }
            } catch (err) {
              apiCallInProgress = false; // 호출 완료
              console.log('⚠️ 서버 정보 파싱 실패:', err.message);
              // 다음 IP로 시도하거나 기본 IP 사용
              if (attemptIndex < ipListToTry.length - 1) {
                console.log(`🔄 다음 IP로 시도: ${ipListToTry[attemptIndex + 1]}`);
                setTimeout(() => checkServerTailScaleIP(ipListToTry[attemptIndex + 1], attemptIndex + 1), 1000);
              } else {
                // TailScale IP 파일이 있으면 사용
                if (clientHasTailScale && serverTailScaleIP) {
                  console.log(`🔷 TailScale IP 파일로 직접 접속 시도: ${serverTailScaleIP}`);
                  checkServer(serverTailScaleIP);
                } else {
                  checkServer(ipList[0]);
                }
              }
            }
          });
        });

        req.on('error', (err) => {
          apiCallInProgress = false; // 호출 완료
          console.log(`⚠️ 서버 정보 API 호출 실패 (${attemptIndex + 1}/${maxApiAttempts}): ${err.message}`);

          // 다음 IP로 시도
          if (attemptIndex < ipListToTry.length - 1) {
            console.log(`🔄 다음 IP로 시도: ${ipListToTry[attemptIndex + 1]}`);
            setTimeout(() => checkServerTailScaleIP(ipListToTry[attemptIndex + 1], attemptIndex + 1), 1000);
          } else if (attemptIndex + 1 < maxApiAttempts && ipListToTry.length > 0) {
            // 첫 번째 IP로 재시도
            console.log(`🔄 첫 번째 IP로 재시도: ${ipListToTry[0]}`);
            setTimeout(() => checkServerTailScaleIP(ipListToTry[0], attemptIndex + 1), 2000);
          } else {
            // 최대 시도 횟수 초과 시 TailScale IP 파일 사용 또는 기본 IP 사용
            console.log(`⚠️ 서버 정보 API 호출 최대 시도 횟수 초과`);
            if (clientHasTailScale && serverTailScaleIP) {
              console.log(`🔷 TailScale IP 파일로 직접 접속 시도: ${serverTailScaleIP}`);
              checkServer(serverTailScaleIP);
            } else {
              checkServer(ipList[0]);
            }
          }
        });

        req.on('timeout', () => {
          req.destroy();
          apiCallInProgress = false; // 호출 완료
          console.log(`⚠️ 서버 정보 API 타임아웃 (${attemptIndex + 1}/${maxApiAttempts})`);

          // 다음 IP로 시도
          if (attemptIndex < ipListToTry.length - 1) {
            console.log(`🔄 다음 IP로 시도: ${ipListToTry[attemptIndex + 1]}`);
            setTimeout(() => checkServerTailScaleIP(ipListToTry[attemptIndex + 1], attemptIndex + 1), 1000);
          } else if (attemptIndex + 1 < maxApiAttempts && ipListToTry.length > 0) {
            // 첫 번째 IP로 재시도
            console.log(`🔄 첫 번째 IP로 재시도: ${ipListToTry[0]}`);
            setTimeout(() => checkServerTailScaleIP(ipListToTry[0], attemptIndex + 1), 2000);
          } else {
            // 최대 시도 횟수 초과 시 TailScale IP 파일 사용 또는 기본 IP 사용
            console.log(`⚠️ 서버 정보 API 타임아웃 최대 시도 횟수 초과`);
            if (clientHasTailScale && serverTailScaleIP) {
              console.log(`🔷 TailScale IP 파일로 직접 접속 시도: ${serverTailScaleIP}`);
              checkServer(serverTailScaleIP);
            } else {
              checkServer(ipList[0]);
            }
          }
        });

        req.end();
      };

      // 첫 번째 IP로 시작
      if (ipListToTry.length > 0) {
        checkServerTailScaleIP(ipListToTry[0], 0);
      } else {
        // IP 목록이 비어있으면 기본 IP 사용
        checkServer(ipList[0]);
      }
    }, waitTime);
  } else {
    // 서버 IP가 지정되어 있으면 더 긴 대기 후 연결 시도
    setTimeout(() => {
      console.log(`✅ 지정된 서버 IP로 접속 시도: ${ipList[0]}:${serverPort}`);
      checkServer(ipList[0]);
    }, waitTime);
  }

  // 창이 닫힐 때
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 로드 오류 처리
  let retryLoadCount = 0;
  const maxRetryLoad = 10; // 재시도 횟수 증가 (간격은 짧게)

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    if (errorCode === -102 || errorCode === -105 || errorCode === -106) {
      // 네트워크 오류 - 서버가 아직 시작되지 않았을 수 있음
      retryLoadCount++;

      if (retryLoadCount < maxRetryLoad) {
        // 로컬 IP와 공인 IP를 번갈아가며 시도
        const tryURL = retryLoadCount % 2 === 0 ? localURL : publicURL;
        console.log(`페이지 로드 재시도 (${retryLoadCount}/${maxRetryLoad}): ${tryURL}`);
        setTimeout(() => {
          mainWindow.loadURL(tryURL);
        }, 1000);
      } else {
        console.log('⚠️ 서버 연결 실패. 서버가 실행 중인지 확인하세요.');
        // 연결 실패 시 안내 페이지 표시
        showErrorPage('서버 연결 실패', '페이지를 로드할 수 없습니다.');
      }
    }
  });

  // 페이지 로드 완료
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('✅ 페이지 로드 완료');
    retryLoadCount = 0; // 재시도 카운트 초기화
  });

  // 메뉴 설정
  createMenu();

  // 키보드 단축키 등록 (개발자 도구)
  const { globalShortcut } = require('electron');

  // F12 키로 개발자 도구 열기
  globalShortcut.register('F12', () => {
    if (mainWindow) {
      mainWindow.webContents.toggleDevTools();
    }
  });

  // Ctrl+Shift+I로 개발자 도구 열기 (Windows/Linux)
  globalShortcut.register('CommandOrControl+Shift+I', () => {
    if (mainWindow) {
      mainWindow.webContents.toggleDevTools();
    }
  });

  // Ctrl+Shift+J로 개발자 도구 열기 (대안)
  globalShortcut.register('CommandOrControl+Shift+J', () => {
    if (mainWindow) {
      mainWindow.webContents.toggleDevTools();
    }
  });
}

// 메뉴 생성
function createMenu() {
  const template = [
    {
      label: '파일',
      submenu: [
        {
          label: '서버 종료',
          accelerator: 'CmdOrCtrl+Shift+Q',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow, {
              type: 'warning',
              title: '서버 종료',
              message: '서버를 종료하시겠습니까?',
              detail: '서버를 종료하면 다른 사용자들이 접속할 수 없습니다.',
              buttons: ['취소', '종료'],
              defaultId: 0,
              cancelId: 0
            }).then((result) => {
              if (result.response === 1) {
                // 서버 종료 (Windows에서는 taskkill 사용)
                if (process.platform === 'win32') {
                  const { exec } = require('child_process');
                  const execOptions = {
                    windowsHide: true, // CMD 창 숨기기
                    shell: false
                  };
                  exec('taskkill /FI "WINDOWTITLE eq New-Chat Server*" /T /F', execOptions, (error) => {
                    if (error) {
                      console.log('서버 종료 오류 (이미 종료되었을 수 있음):', error.message);
                    } else {
                      console.log('서버가 종료되었습니다.');
                    }
                  });
                }
                app.quit();
              }
            });
          }
        },
        { type: 'separator' },
        {
          label: '프로그램 종료 (서버 유지)',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: '보기',
      submenu: [
        { role: 'reload', label: '새로고침', accelerator: 'CmdOrCtrl+R' },
        { role: 'forceReload', label: '강제 새로고침', accelerator: 'CmdOrCtrl+Shift+R' },
        { role: 'toggleDevTools', label: '개발자 도구', accelerator: 'F12' },
        { type: 'separator' },
        { role: 'resetZoom', label: '확대/축소 초기화', accelerator: 'CmdOrCtrl+0' },
        { role: 'zoomIn', label: '확대', accelerator: 'CmdOrCtrl+Plus' },
        { role: 'zoomOut', label: '축소', accelerator: 'CmdOrCtrl+-' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '전체화면', accelerator: 'F11' }
      ]
    },
    {
      label: '도움말',
      submenu: [
        {
          label: '정보',
          click: () => {
            const { dialog } = require('electron');
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'New-Chat 정보',
              message: 'New-Chat',
              detail: '버전: 1.0.0\n실시간 채팅 및 파일 전송 프로그램'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

// 앱이 준비되면
app.whenReady().then(() => {
  console.log('Electron 앱 준비 완료');

  // 참고: CSP 경고 억제는 파일 상단에서 이미 설정되었습니다
  // 프로덕션 빌드에서는 자동으로 경고가 나타나지 않습니다

  // 서버 시작
  startServer();

  // 창을 즉시 생성 (서버는 백그라운드에서 시작 중)
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 모든 창이 닫히면
app.on('window-all-closed', () => {
  // 프로그램 종료 시 서버도 종료
  console.log('Electron 창이 닫혔습니다. 서버 종료 중...');

  // 전역 단축키 해제
  const { globalShortcut } = require('electron');
  globalShortcut.unregisterAll();

  killServerAndExit();

  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// 앱 종료 전
app.on('before-quit', () => {
  console.log('Electron 앱 종료. 서버 종료 중...');
  killServerAndExit();
});

// 서버 종료 함수
function killServerAndExit() {
  if (process.platform === 'win32') {
    const { exec } = require('child_process');
    const execOptions = {
      windowsHide: true, // CMD 창 숨기기
      shell: false
    };

    // 포트 3000을 사용하는 Node.js 프로세스 종료
    console.log('포트 3000을 사용하는 프로세스 종료 중...');
    exec('netstat -ano | findstr :3000', execOptions, (error, stdout) => {
      if (stdout) {
        const lines = stdout.trim().split('\n');
        const pids = new Set();
        lines.forEach(line => {
          const parts = line.trim().split(/\s+/);
          if (parts.length > 0) {
            const pid = parts[parts.length - 1];
            if (pid && !isNaN(pid)) {
              pids.add(pid);
            }
          }
        });

        pids.forEach(pid => {
          exec(`taskkill /F /PID ${pid}`, execOptions, (err) => {
            if (!err || err.message.includes('프로세스를 찾을 수 없습니다')) {
              console.log(`서버 프로세스 ${pid} 종료됨`);
            }
          });
        });
      }

      // 서버 프로세스 종료 (이미 위에서 처리됨)

      // Electron 프로세스도 종료
      setTimeout(() => {
        process.exit(0);
      }, 1000);
    });
  } else {
    // Linux/Mac
    if (serverProcess) {
      serverProcess.kill();
    }
    process.exit(0);
  }
}

// 예외 처리
process.on('uncaughtException', (error) => {
  console.error('예외 발생:', error);
});

