// Socket.io 연결 설정
// 현재 페이지 URL을 기본값으로 사용 (페이지가 로드된 주소로 연결)
let SERVER_URL = window.location.origin;
let socket; // 전역 socket 변수

// 현재 접속 주소가 TailScale IP인지 먼저 확인
const currentHostname = window.location.hostname;
const isCurrentTailScale = currentHostname.startsWith('100.');

console.log('🌐 현재 페이지 URL:', window.location.origin);
console.log('🌐 현재 호스트명:', currentHostname);

// 서버 정보가 주입되어 있으면 확인하되, 현재 페이지 URL과 다르면 현재 페이지 URL 우선 사용
if (window.TARGET_SERVER_URL) {
  const targetURL = window.TARGET_SERVER_URL;
  const currentURL = window.location.origin;

  // 현재 페이지 URL과 목표 URL이 같으면 사용, 다르면 현재 페이지 URL 사용
  if (targetURL === currentURL) {
    SERVER_URL = targetURL;
    console.log('✅ 서버 정보 사용 (현재 페이지와 일치):', SERVER_URL);
  } else {
    SERVER_URL = currentURL;
    console.log('⚠️ 서버 정보와 현재 페이지 URL이 다릅니다.');
    console.log('   서버 정보:', targetURL);
    console.log('   현재 페이지:', currentURL);
    console.log('   현재 페이지 URL 사용:', SERVER_URL);
  }

  // TailScale IP 확인
  if (SERVER_URL.includes('100.')) {
    console.log('🔷 TailScale IP 감지됨:', SERVER_URL);
  }
  // 즉시 Socket.io 연결 초기화
  initSocket(SERVER_URL);
} else if (window.SERVER_INFO) {
  // 서버 정보는 있지만 TARGET_SERVER_URL이 없는 경우
  const currentURL = window.location.origin;

  // 현재 페이지 URL과 일치하는지 확인
  let suggestedURL;
  if (window.SERVER_INFO.isTailScale && window.SERVER_INFO.useTailScale !== false) {
    suggestedURL = window.SERVER_INFO.localURL;
  } else {
    suggestedURL = window.SERVER_INFO.targetURL || window.SERVER_INFO.localURL;
  }

  // 현재 페이지 URL과 일치하면 사용, 다르면 현재 페이지 URL 사용
  if (suggestedURL === currentURL) {
    SERVER_URL = suggestedURL;
    console.log('✅ 서버 정보에서 URL 결정:', SERVER_URL);
  } else {
    SERVER_URL = currentURL;
    console.log('⚠️ 서버 정보 URL과 현재 페이지 URL이 다릅니다.');
    console.log('   서버 정보 URL:', suggestedURL);
    console.log('   현재 페이지 URL:', currentURL);
    console.log('   현재 페이지 URL 사용:', SERVER_URL);
  }

  // 즉시 Socket.io 연결 초기화
  initSocket(SERVER_URL);
} else {
  // 서버 정보가 없으면 현재 페이지 URL 사용
  SERVER_URL = window.location.origin;
  console.log('ℹ️ 서버 정보가 없습니다. 현재 페이지 URL 사용:', SERVER_URL);
  // 즉시 Socket.io 연결 초기화
  initSocket(SERVER_URL);

  // API로 서버 정보 가져오기 시도 (선택적)
  const fetchWithTimeout = (url, timeout = 10000) => {
    return Promise.race([
      fetch(url),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Request timeout')), timeout)
      )
    ]);
  };

  fetchWithTimeout('/api/server-info', 10000)
    .then(response => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.json();
    })
    .then(data => {
      console.log('📡 API 응답 데이터:', data);

      // 현재 페이지 URL과 일치하는지 확인
      const currentURL = window.location.origin;
      let suggestedURL;

      if (data.isTailScale && data.useTailScale !== false && data.localIP && data.localIP.startsWith('100.')) {
        suggestedURL = data.localURL;
      } else {
        suggestedURL = data.targetURL || data.localURL || data.publicURL;
      }

      // 현재 페이지 URL과 다르고 Socket이 연결되어 있으면 재연결
      if (suggestedURL && suggestedURL !== currentURL && socket && socket.connected) {
        console.log('🔄 서버 정보에 따라 다른 주소로 재연결:', suggestedURL);
        SERVER_URL = suggestedURL;
        socket.disconnect();
        initSocket(SERVER_URL);
      }
    })
    .catch(err => {
      // API 호출 실패는 무시 (이미 현재 페이지 URL로 연결됨)
      console.log('ℹ️ 서버 정보 API 호출 실패, 현재 페이지 URL 유지:', err.message);
    });
}

// Socket.io 초기화 함수
function initSocket(serverURL) {
  if (socket && socket.connected) {
    socket.disconnect();
  }

  // TailScale IP인 경우 타임아웃 설정 (빠른 연결을 위해 줄임)
  const isTailScale = serverURL.includes('100.');
  const connectionTimeout = isTailScale ? 15000 : 10000; // TailScale: 15초, 일반: 10초
  const reconnectionAttempts = isTailScale ? 5 : 3; // TailScale: 5회, 일반: 3회

  socket = io(serverURL, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 500, // 재시도 간격을 1초에서 0.5초로 줄임
    reconnectionDelayMax: 2000, // 최대 재시도 간격을 5초에서 2초로 줄임
    reconnectionAttempts: reconnectionAttempts,
    forceNew: false,
    timeout: connectionTimeout,
    upgrade: true,
    rememberUpgrade: false
  });

  if (isTailScale) {
    console.log('🔷 TailScale 연결 설정: 타임아웃 15초, 재시도 5회');
    console.log('🔷 TailScale 연결 디버깅 정보:');
    console.log('   - 연결 주소:', serverURL);
    console.log('   - 현재 페이지 주소:', window.location.href);
    console.log('   - 브라우저가 TailScale IP로 접속했는지 확인 필요');
  }

  console.log('🌐 Socket.io 연결 주소:', serverURL);

  // 연결 디버깅 (전역 핸들러가 있으므로 여기서는 로그만)
  socket.on('connect', () => {
    console.log('✅ Socket.io 연결 성공! (initSocket 내부)');
    console.log('   - Socket ID:', socket.id);
    console.log('   - 연결 주소:', serverURL);
  });

  socket.on('connect_error', (error) => {
    console.error('❌ Socket.io 연결 오류 (initSocket 내부):');
    console.error('   - 오류 타입:', error.type);
    console.error('   - 오류 메시지:', error.message);
    console.error('   - 연결 시도 주소:', serverURL);
    console.error('   - 오류 상세:', error);

    // 연결 오류 시 UI 업데이트
    const statusTextEl = document.getElementById('statusText');
    const statusDotEl = document.getElementById('statusDot');
    if (statusTextEl) {
      statusTextEl.textContent = '연결 실패';
    }
    if (statusDotEl) {
      statusDotEl.className = 'status-dot offline';
    }
  });

  // 연결 시도 중 상태 표시 (DOM 요소를 직접 가져옴)
  const statusTextEl = document.getElementById('statusText');
  const statusDotEl = document.getElementById('statusDot');
  if (statusTextEl) {
    statusTextEl.textContent = '연결 시도 중...';
  }
  if (statusDotEl) {
    statusDotEl.className = 'status-dot offline';
  }

  return socket;
}

// 서버 주소 표시 (디버깅용 - 프로덕션에서는 제거 가능)
// console.log('🌐 서버 주소:', SERVER_URL);

let currentUsername = '';
let selectedFiles = [];
let currentChatTarget = null; // null이면 전체 채팅, 아니면 1:1 채팅 대상
let pendingUsername = null; // 사용자 이름 설정 대기 중인 이름

// DOM 요소 (initSocket 호출 전에 초기화)
const usernameInput = document.getElementById('usernameInput');
const setUsernameBtn = document.getElementById('setUsernameBtn');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const chatMessages = document.getElementById('chatMessages');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const usersList = document.getElementById('usersList');
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');

// Socket.io 연결 생성 (DOM 요소 초기화 후)
// 서버 정보가 없을 때만 여기서 초기화 (서버 정보가 있으면 이미 위에서 초기화됨)
if (!window.TARGET_SERVER_URL && !window.SERVER_INFO) {
  socket = initSocket(SERVER_URL);
}


// 페이지 로드 시 안내 메시지
window.addEventListener('DOMContentLoaded', () => {
    addSystemMessage('👋 채팅방에 오신 것을 환영합니다!');
    // 대기 메시지 제거 - 연결 상태는 Socket.io 이벤트로 처리
});

// 연결 상태 업데이트 (전역 핸들러)
socket.on('connect', () => {
    connectionFailureCount = 0; // 연결 성공 시 카운터 리셋
    console.log('✅ Socket.io 연결 성공! (전역 핸들러)');
    console.log('   - Socket ID:', socket.id);
    console.log('   - 연결 상태:', socket.connected);

    // 연결 성공 시 대기 메시지 제거 (있는 경우)
    const chatMessages = document.getElementById('chatMessages');
    if (chatMessages) {
        const messages = chatMessages.querySelectorAll('.system-message');
        messages.forEach(msg => {
            const text = msg.textContent || '';
            if (text.includes('연결 중') || text.includes('서버 응답을 기다리고') || text.includes('서버에 연결하는 중')) {
                msg.remove();
            }
        });
    }

    // UI 상태 업데이트 (안전하게)
    const statusDotEl = document.getElementById('statusDot');
    const statusTextEl = document.getElementById('statusText');
    if (statusDotEl) {
        statusDotEl.className = 'status-dot online';
    }
    if (statusTextEl) {
        statusTextEl.textContent = '연결됨';
    }

    // 접속 주소 표시
    const serverAddr = window.location.hostname;
    const serverPort = window.location.port || '3000';
    let connectionInfo = '✅ 서버에 연결되었습니다.';

    // 서버 정보가 있으면 더 자세한 정보 표시
    if (window.SERVER_INFO) {
        if (serverAddr === window.SERVER_INFO.publicIP) {
            connectionInfo += `\n🌐 접속 주소: 공인 IP (${serverAddr}:${serverPort})`;
            connectionInfo += `\n💡 다른 네트워크에서 접속 중`;
            if (window.SERVER_INFO.forcePublicIP) {
                connectionInfo += `\n⚙️ 설정: 공인 IP 강제 사용 중`;
            }
        } else if (serverAddr === window.SERVER_INFO.localIP) {
            // TailScale IP 확인
            if (serverAddr.startsWith('100.')) {
                connectionInfo += `\n🔷 접속 주소: TailScale IP (${serverAddr}:${serverPort})`;
                connectionInfo += `\n💡 TailScale 네트워크를 통해 접속 중`;
            } else {
                connectionInfo += `\n🌐 접속 주소: 로컬 IP (${serverAddr}:${serverPort})`;
                connectionInfo += `\n💡 같은 네트워크에서 접속 중`;
            }
            if (window.SERVER_INFO.forcePublicIP) {
                connectionInfo += `\n⚠️ 설정은 공인 IP 강제이지만 로컬 접속이 사용되었습니다.`;
            }
        } else if (serverAddr === '127.0.0.1' || serverAddr === 'localhost') {
            connectionInfo += `\n🌐 접속 주소: 로컬호스트 (${serverAddr}:${serverPort})`;
        } else {
            connectionInfo += `\n🌐 접속 주소: ${serverAddr}:${serverPort}`;
        }
    } else {
        if (serverAddr === '59.10.19.231') {
            connectionInfo += `\n🌐 접속 주소: 공인 IP (${serverAddr}:${serverPort})`;
        } else if (serverAddr === '192.168.0.23') {
            connectionInfo += `\n🌐 접속 주소: 로컬 IP (${serverAddr}:${serverPort})`;
        } else if (serverAddr === '127.0.0.1' || serverAddr === 'localhost') {
            connectionInfo += `\n🌐 접속 주소: 로컬호스트 (${serverAddr}:${serverPort})`;
        } else {
            connectionInfo += `\n🌐 접속 주소: ${serverAddr}:${serverPort}`;
        }
    }

    addSystemMessage(connectionInfo);

    // 연결 시 사용자 이름이 이미 설정되어 있으면 다시 전송
    if (currentUsername) {
        socket.emit('set-username', currentUsername);
    }

    // 연결 후 사용자 목록 요청 (즉시 + 지연)
    socket.emit('request-users-list');

    // 추가 요청 (서버 응답 지연 대비)
    setTimeout(() => {
        if (socket.connected) {
            socket.emit('request-users-list');
        }
    }, 2000);

    // 추가 요청 (더 긴 지연)
    setTimeout(() => {
        if (socket.connected) {
            socket.emit('request-users-list');
        }
    }, 5000);
});

socket.on('connected', (data) => {
    // 서버 연결 확인됨
});

socket.on('disconnect', () => {
    // UI 상태 업데이트 (안전하게)
    const statusDotEl = document.getElementById('statusDot');
    const statusTextEl = document.getElementById('statusText');
    if (statusDotEl) {
        statusDotEl.className = 'status-dot offline';
    }
    if (statusTextEl) {
        statusTextEl.textContent = '연결 끊김';
    }
    addSystemMessage('⚠️ 서버 연결이 끊어졌습니다.');
});

// 연결 실패 횟수 추적
let connectionFailureCount = 0;
const MAX_FAILURE_RETRIES = 3;

socket.on('connect_error', (error) => {
    connectionFailureCount++;

    // UI 상태 업데이트 (안전하게)
    const statusDotEl = document.getElementById('statusDot');
    const statusTextEl = document.getElementById('statusText');
    if (statusDotEl) {
        statusDotEl.className = 'status-dot offline';
    }
    if (statusTextEl) {
        statusTextEl.textContent = '연결 실패';
    }
    const serverAddr = window.location.hostname;
    let errorMsg = '❌ 서버 연결에 실패했습니다.';

    // 실패 횟수 표시
    if (connectionFailureCount > 1) {
        errorMsg += `\n🔄 재시도 횟수: ${connectionFailureCount}/${MAX_FAILURE_RETRIES}`;
    } else {
        errorMsg += '\n💡 자동으로 재시도 중...';
    }

    // TailScale IP로 접속 시도 중인 경우
    if (serverAddr.startsWith('100.') || SERVER_URL.includes('100.')) {
        errorMsg += '\n🔷 TailScale IP로 연결 시도 중...';
        errorMsg += '\n💡 TailScale 설치 직후 즉시 접속이 안 되는 경우:';
        errorMsg += '\n   1. TailScale이 완전히 연결될 때까지 기다리세요 (10-60초 소요)';
        errorMsg += '\n   2. TailScale 앱에서 "Connected" 상태인지 확인하세요';
        errorMsg += '\n   3. 서버를 재시작하면 TailScale IP를 자동 감지합니다';
        errorMsg += '\n   4. quick-tailscale-fix.bat 실행하여 상태 확인';
        errorMsg += '\n💡 일반적인 확인 사항:';
        errorMsg += '\n   1. 서버와 클라이언트 모두 TailScale이 실행 중인지 확인';
        errorMsg += '\n   2. 같은 TailScale 계정으로 로그인되어 있는지 확인';
        errorMsg += '\n   3. 방화벽에서 포트 3000이 허용되어 있는지 확인';
        errorMsg += '\n   4. check-tailscale.bat 실행하여 TailScale 상태 확인';
        errorMsg += `\n🔍 연결 주소: ${SERVER_URL}`;

        // 대안 제시
        if (window.SERVER_INFO && window.SERVER_INFO.localIP && !window.SERVER_INFO.localIP.startsWith('100.')) {
            errorMsg += `\n💡 대안: 로컬 IP로 시도 - http://${window.SERVER_INFO.localIP}:3000`;
        }

        console.error('❌ TailScale IP 연결 오류:', error);
        console.error('   연결 시도 주소:', SERVER_URL);
        console.error('   실패 횟수:', connectionFailureCount);

        // TailScale IP로 연결 실패 시 재시도 (빠른 재시도)
        if (connectionFailureCount <= MAX_FAILURE_RETRIES) {
            const retryDelay = connectionFailureCount * 1000; // 점진적 지연 (1초, 2초, 3초)
            setTimeout(() => {
                if (!socket.connected) {
                    console.log(`🔄 TailScale IP 연결 재시도 중... (${retryDelay/1000}초 후, ${connectionFailureCount}/${MAX_FAILURE_RETRIES})`);
                    socket.disconnect();
                    setTimeout(() => {
                        initSocket(SERVER_URL);
                    }, 500); // 재시도 대기 시간을 2초에서 0.5초로 줄임
                }
            }, retryDelay);
        } else {
            errorMsg += '\n❌ 최대 재시도 횟수에 도달했습니다.';
            errorMsg += '\n💡 페이지를 새로고침하거나 서버 상태를 확인하세요.';

            // 대안 IP로 시도
            if (window.SERVER_INFO && window.SERVER_INFO.localIP && !window.SERVER_INFO.localIP.startsWith('100.')) {
                errorMsg += `\n🔄 로컬 IP로 자동 전환 시도 중...`;
                setTimeout(() => {
                    const localURL = `http://${window.SERVER_INFO.localIP}:${window.SERVER_INFO.port || 3000}`;
                    console.log('🔄 로컬 IP로 전환 시도:', localURL);
                    connectionFailureCount = 0; // 카운터 리셋
                    SERVER_URL = localURL;
                    socket.disconnect();
                    initSocket(localURL);
                }, 1000); // 대기 시간을 5초에서 1초로 줄임
            }
        }
    }
    // 공인 IP로 접속 시도 중인 경우 안내
    else if (serverAddr === '59.10.19.231') {
        errorMsg += '\n💡 다른 게이트웨이에서 접속하려면 포트 포워딩이 필요합니다.';
        errorMsg += '\n💡 같은 네트워크에서는 http://192.168.0.23:3000 으로 접속해보세요.';
        errorMsg += '\n💡 또는 TailScale을 사용하면 포트 포워딩 없이 접속 가능합니다.';
    } else if (serverAddr !== 'localhost' && serverAddr !== '127.0.0.1' && !serverAddr.startsWith('192.168.')) {
        errorMsg += `\n💡 접속 주소: ${window.location.origin}`;
        errorMsg += '\n💡 서버가 실행 중인지 확인하세요.';
        errorMsg += '\n💡 서버 컴퓨터에서 서버가 정상적으로 시작되었는지 확인하세요.';
    } else if (serverAddr.startsWith('192.168.')) {
        errorMsg += '\n💡 같은 네트워크에서 접속 중입니다.';
        errorMsg += '\n💡 확인 사항:';
        errorMsg += '\n   1. 서버가 실행 중인지 확인';
        errorMsg += '\n   2. 방화벽 설정 확인 (setup-firewall.bat 실행)';
        errorMsg += '\n   3. 서버와 같은 네트워크에 연결되어 있는지 확인';
        if (window.SERVER_INFO && window.SERVER_INFO.localIP) {
            errorMsg += `\n💡 서버 IP: ${window.SERVER_INFO.localIP}:3000`;
        }
    }

    // 타임아웃 에러인지 확인
    const isTimeout = error.message && (
        error.message.includes('timeout') ||
        error.message.includes('Timeout') ||
        error.message.includes('ETIMEDOUT') ||
        error.type === 'TransportError'
    );

    if (isTimeout) {
        errorMsg += '\n⏱️ 연결 타임아웃 발생';
        if (serverAddr.startsWith('100.') || SERVER_URL.includes('100.')) {
            errorMsg += '\n💡 TailScale 설치 직후에는 연결 설정에 시간이 걸릴 수 있습니다.';
            errorMsg += '\n💡 TailScale 앱에서 연결 상태를 확인하고 "Connected"가 될 때까지 기다리세요.';
            errorMsg += '\n💡 서버를 재시작하면 TailScale IP를 자동으로 감지합니다.';
            errorMsg += '\n💡 잠시 후 자동으로 재시도합니다.';
        }
    } else {
        errorMsg += `\n❌ 오류: ${error.message || error}`;
    }

    console.error('❌ Socket.io 연결 오류:', error);
    console.error('   연결 시도 주소:', SERVER_URL);
    console.error('   타임아웃 여부:', isTimeout);
    console.error('   에러 상세:', error);

    // 첫 번째 실패 시에만 메시지 표시 (재시도 중에는 표시하지 않음)
    if (connectionFailureCount === 1) {
        addSystemMessage(errorMsg);
    } else if (connectionFailureCount > MAX_FAILURE_RETRIES) {
        // 최대 재시도 횟수 초과 시 최종 메시지
        errorMsg += '\n\n🔧 해결 방법:';
        errorMsg += '\n1. 페이지를 새로고침하세요 (F5)';
        errorMsg += '\n2. 서버가 실행 중인지 확인하세요';
        errorMsg += '\n3. diagnose-connection.bat 실행하여 네트워크 상태 확인';
        if (window.SERVER_INFO && window.SERVER_INFO.localIP && !window.SERVER_INFO.localIP.startsWith('100.')) {
            errorMsg += `\n4. 직접 접속 시도: http://${window.SERVER_INFO.localIP}:3000`;
        }
        addSystemMessage(errorMsg);
    }
});

// 연결 타임아웃 이벤트 핸들러
socket.on('connect_timeout', () => {
    // UI 상태 업데이트 (안전하게)
    const statusDotEl = document.getElementById('statusDot');
    const statusTextEl = document.getElementById('statusText');
    if (statusDotEl) {
        statusDotEl.className = 'status-dot offline';
    }
    if (statusTextEl) {
        statusTextEl.textContent = '연결 타임아웃';
    }

    let timeoutMsg = '⏱️ 서버 연결 타임아웃이 발생했습니다.';

    if (SERVER_URL.includes('100.')) {
        timeoutMsg += '\n🔷 TailScale 연결 타임아웃';
        timeoutMsg += '\n💡 TailScale 설치 직후 즉시 접속이 안 되는 경우:';
        timeoutMsg += '\n   1. TailScale이 완전히 연결될 때까지 기다리세요 (10-60초 소요)';
        timeoutMsg += '\n   2. TailScale 앱에서 "Connected" 상태인지 확인하세요';
        timeoutMsg += '\n   3. 서버를 재시작하면 TailScale IP를 자동 감지합니다';
        timeoutMsg += '\n💡 일반적인 확인 사항:';
        timeoutMsg += '\n   1. TailScale이 정상적으로 연결되어 있는지 확인';
        timeoutMsg += '\n   2. 네트워크 연결 상태 확인';
        timeoutMsg += '\n   3. 방화벽 설정 확인';
        timeoutMsg += '\n   4. quick-tailscale-fix.bat 실행하여 상태 확인';
        timeoutMsg += '\n💡 자동으로 재시도합니다...';

        // TailScale 타임아웃 시 빠른 재시도
        setTimeout(() => {
            if (!socket.connected) {
                console.log('🔄 TailScale 연결 재시도 (타임아웃 후)...');
                socket.disconnect();
                setTimeout(() => {
                    initSocket(SERVER_URL);
                }, 1000); // 재시도 대기 시간을 5초에서 1초로 줄임
            }
        }, 2000); // 타임아웃 후 재시도 대기 시간을 10초에서 2초로 줄임
    } else {
        timeoutMsg += '\n💡 서버가 응답하지 않습니다.';
        timeoutMsg += '\n💡 서버가 실행 중인지 확인하세요.';
    }

    console.error('⏱️ Socket.io 연결 타임아웃');
    console.error('   연결 시도 주소:', SERVER_URL);

    addSystemMessage(timeoutMsg);
});

// Socket.io 연결 시도 중

// 사용자 이름 설정
setUsernameBtn.addEventListener('click', setUsername);

function setUsername() {
    // 이미 입장한 상태면 나가기 처리
    if (currentUsername) {
        leaveChat();
        return;
    }

    const username = usernameInput.value.trim();
    if (!username) {
        addSystemMessage('⚠️ 사용자 이름을 입력해주세요.');
        usernameInput.focus();
        return;
    }

    if (username.length > 20) {
        addSystemMessage('⚠️ 사용자 이름은 20자 이하여야 합니다.');
        usernameInput.focus();
        return;
    }

    // 연결 상태 확인 (더 관대한 체크)
    if (!socket) {
        console.error('❌ Socket 객체가 없습니다. 초기화 시도...');
        // Socket 객체가 없으면 초기화 시도
        socket = initSocket(SERVER_URL);
        // 초기화 후 잠시 대기 후 재시도
        setTimeout(() => {
            if (socket && socket.connected) {
                setUsername(); // 재시도
            } else {
                addSystemMessage('⚠️ Socket 연결을 초기화할 수 없습니다. 페이지를 새로고침해주세요.');
            }
        }, 1000);
        return;
    }

    // 연결 중이면 잠시 대기
    if (socket.connecting) {
        console.log('⏳ Socket.io 연결 중... 잠시만 기다려주세요.');
        let waitCount = 0;
        const maxWait = 50; // 최대 5초 (100ms * 50)
        const checkConnection = setInterval(() => {
            waitCount++;
            if (socket.connected) {
                clearInterval(checkConnection);
                setUsername(); // 연결 완료 시 재시도
            } else if (waitCount >= maxWait) {
                clearInterval(checkConnection);
                // 연결 실패해도 시도 (서버가 응답할 수 있음)
                console.log('⚠️ 연결 대기 시간 초과, 그래도 시도합니다...');
                setUsername();
            }
        }, 100); // 100ms마다 확인
        return;
    }

    // 연결이 끊어진 경우 재연결 시도
    if (!socket.connected) {
        console.warn('⚠️ Socket.io 연결 상태:', {
            connected: socket.connected,
            connecting: socket.connecting,
            disconnected: socket.disconnected
        });

        // 이미 연결 중이면 대기
        if (socket.connecting) {
            console.log('⏳ Socket.io 연결 중... 잠시만 기다려주세요.');
            addSystemMessage('⏳ 서버 연결 중... 잠시만 기다려주세요.');
            setUsernameBtn.disabled = true;
            setUsernameBtn.textContent = '연결 중...';

            let waitCount = 0;
            const maxWait = 50; // 최대 5초
            const waitCheck = setInterval(() => {
                waitCount++;
                if (socket.connected) {
                    clearInterval(waitCheck);
                    console.log('✅ Socket.io 연결 완료');
                    setUsername(); // 연결 완료 시 재시도
                } else if (waitCount >= maxWait) {
                    clearInterval(waitCheck);
                    addSystemMessage('⚠️ 서버 연결 시간이 초과되었습니다. 페이지를 새로고침해주세요.');
                    setUsernameBtn.disabled = false;
                    setUsernameBtn.textContent = '입장';
                }
            }, 100);
            return;
        }

        // 재연결 시도
        console.log('🔄 Socket.io 재연결 시도...');
        addSystemMessage('🔄 서버 재연결 시도 중...');
        setUsernameBtn.disabled = true;
        setUsernameBtn.textContent = '재연결 중...';

        socket.connect();

        // 재연결 대기 (최대 5초)
        let reconnectWait = 0;
        const reconnectCheck = setInterval(() => {
            reconnectWait++;
            if (socket.connected) {
                clearInterval(reconnectCheck);
                console.log('✅ Socket.io 재연결 성공');
                setUsername(); // 연결 완료 시 재시도
            } else if (reconnectWait >= 50) {
                clearInterval(reconnectCheck);
                // 재연결 실패 시 에러 메시지 (무한 루프 방지)
                console.error('❌ Socket.io 재연결 실패');
                addSystemMessage('⚠️ 서버에 연결할 수 없습니다. 페이지를 새로고침해주세요.');
                setUsernameBtn.disabled = false;
                setUsernameBtn.textContent = '입장';
                // 무한 루프 방지: 재연결 실패 시 setUsername()을 다시 호출하지 않음
            }
        }, 100);
        return;
    }

    // 입장 처리
    console.log('📤 사용자 이름 설정 시도:', username);
    console.log('   Socket 연결 상태:', socket ? socket.connected : 'socket 없음');

    // Socket이 없으면 에러
    if (!socket) {
        console.error('❌ Socket 객체가 없습니다.');
        addSystemMessage('⚠️ 서버에 연결되지 않았습니다. 페이지를 새로고침해주세요.');
        return;
    }

    // 연결되지 않았으면 에러
    if (!socket.connected) {
        console.error('❌ Socket이 연결되지 않았습니다.');
        addSystemMessage('⚠️ 서버에 연결되지 않았습니다. 잠시 후 다시 시도해주세요.');
        return;
    }

    // 사용자 이름 설정 전송
    try {
        // 타임아웃 플래그 설정
        let usernameSetSuccess = false;
        let handlerExecuted = false; // 핸들러 실행 여부 플래그
        const requestedUsername = username; // 요청한 사용자 이름 저장
        pendingUsername = username; // 전역 변수에 저장 (폴백 로직용)

        // 타임아웃 설정 (5초 내에 응답이 없으면 에러)
        const timeoutId = setTimeout(() => {
            if (!usernameSetSuccess && currentUsername !== requestedUsername && !handlerExecuted) {
                console.warn('⚠️ 사용자 이름 설정 응답 타임아웃');
                console.warn('   요청한 사용자 이름:', requestedUsername);
                console.warn('   현재 사용자 이름:', currentUsername);
                console.warn('   핸들러 실행 여부:', handlerExecuted);
                console.warn('   ⚠️ 하지만 사용자 목록을 확인하여 폴백 로직이 작동할 수 있습니다.');
                // pendingUsername은 유지 (사용자 목록 폴백 로직에서 사용)
                handlerExecuted = true; // 타임아웃 발생 플래그 설정

                // 핸들러 정리
                socket.off('username-set-success', successHandler);
                socket.off('username-taken', takenHandler);

                // 사용자 목록 요청 (폴백 로직을 위해)
                socket.emit('request-users-list');
            }
        }, 5000); // 타임아웃을 5초로 단축

        // 성공 이벤트 핸들러 (일회성)
        const successHandler = (data) => {
            if (handlerExecuted) {
                console.log('⚠️ 핸들러가 이미 실행됨, 무시:', data);
                return; // 이미 처리되었으면 무시
            }
            console.log('📥 username-set-success 이벤트 수신 (일회성 핸들러):', data);
            console.log('   요청한 사용자 이름:', requestedUsername);
            console.log('   받은 사용자 이름:', data.username);

            if (data.username === requestedUsername) {
                handlerExecuted = true;
                usernameSetSuccess = true;
                clearTimeout(timeoutId);
                pendingUsername = null; // 성공 시 대기 상태 해제

                // 핸들러 제거
                socket.off('username-set-success', successHandler);
                socket.off('username-taken', takenHandler);

                // UI 업데이트 직접 처리
                currentUsername = data.username;
                usernameInput.disabled = true;
                setUsernameBtn.textContent = '나가기';
                setUsernameBtn.disabled = false;
                addSystemMessage(`✅ 환영합니다, ${data.username}님!`);
                messageInput.focus();

                // 사용자 목록 요청
                socket.emit('request-users-list');
                setTimeout(() => {
                    if (socket.connected) {
                        socket.emit('request-users-list');
                    }
                }, 500);
                setTimeout(() => {
                    if (socket.connected) {
                        socket.emit('request-users-list');
                    }
                }, 2000);
            } else {
                console.log('⚠️ 사용자 이름 불일치, 무시');
            }
        };

        // 중복 이벤트 핸들러 (일회성)
        const takenHandler = (data) => {
            if (handlerExecuted) {
                console.log('⚠️ 핸들러가 이미 실행됨, 무시:', data);
                return; // 이미 처리되었으면 무시
            }
            console.log('📥 username-taken 이벤트 수신 (일회성 핸들러):', data);
            console.log('   요청한 사용자 이름:', requestedUsername);
            console.log('   받은 사용자 이름:', data.username);

            if (data.username === requestedUsername) {
                handlerExecuted = true;
                clearTimeout(timeoutId);
                pendingUsername = null; // 실패 시 대기 상태 해제

                // 핸들러 제거
                socket.off('username-set-success', successHandler);
                socket.off('username-taken', takenHandler);

                // UI 업데이트 직접 처리
                addSystemMessage(`⚠️ 사용자 이름 "${data.username}"이(가) 이미 사용 중입니다. 다른 이름을 사용해주세요.`);
                usernameInput.disabled = false;
                setUsernameBtn.disabled = false;
                setUsernameBtn.textContent = '입장';
                currentUsername = '';
                usernameInput.focus();
            } else {
                console.log('⚠️ 사용자 이름 불일치, 무시');
            }
        };

        // 이벤트 핸들러 등록 (일반 on 사용 후 수동 제거)
        // 핸들러를 먼저 등록한 후 이벤트 전송
        console.log('📌 이벤트 핸들러 등록 중...');
        socket.on('username-set-success', successHandler);
        socket.on('username-taken', takenHandler);

        // 사용자 이름 전송
        console.log('📤 set-username 이벤트 전송:', username);
        socket.emit('set-username', username);
        console.log('✅ 사용자 이름 전송 완료, 서버 응답 대기 중...');
        console.log('   요청한 사용자 이름:', username);
        console.log('   Socket ID:', socket.id);

        // 서버 응답을 기다리는 동안 버튼 비활성화
        setUsernameBtn.disabled = true;
        setUsernameBtn.textContent = '입장 중...';
    } catch (err) {
        console.error('❌ 사용자 이름 전송 오류:', err);
        addSystemMessage('⚠️ 사용자 이름 전송에 실패했습니다. 다시 시도해주세요.');
        setUsernameBtn.disabled = false;
        setUsernameBtn.textContent = '입장';
        return;
    }
}

// 채팅방 나가기 함수
function leaveChat() {
    if (!currentUsername) {
        return;
    }

    // 서버에 연결되어 있으면 나가기 이벤트 전송
    if (socket.connected) {
        socket.emit('leave-chat');
        socket.disconnect();
    }

    // 상태 초기화
    currentUsername = '';
    currentChatTarget = null;
    usernameInput.value = '';
    usernameInput.disabled = false;
    setUsernameBtn.textContent = '입장';
    setUsernameBtn.disabled = false;

    // 채팅 메시지 초기화
    chatMessages.innerHTML = '';
    usersList.innerHTML = '';

    // 채팅 모드 초기화
    updateChatHeader();

    addSystemMessage('👋 채팅방을 나갔습니다.');
    usernameInput.focus();

    // 잠시 후 재연결
    setTimeout(() => {
        if (!socket.connected) {
            socket.connect();
        }
    }, 1000);
}

// Enter 키로 사용자 이름 설정
usernameInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        setUsername();
    }
});

// 채팅 메시지 전송
sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        sendMessage();
    }
});

function sendMessage() {
    const message = messageInput.value.trim();

    if (!currentUsername) {
        addSystemMessage('⚠️ 먼저 사용자 이름을 설정해주세요.');
        usernameInput.focus();
        return;
    }

    if (!message) {
        return;
    }

    if (!socket || !socket.connected) {
        if (socket && socket.connecting) {
            addSystemMessage('⏳ 서버 연결 중... 잠시만 기다려주세요.');
            return;
        }
        addSystemMessage('⚠️ 서버에 연결되지 않았습니다. 잠시 후 다시 시도해주세요.');
        return;
    }

    // 1:1 채팅인지 전체 채팅인지 확인
    if (currentChatTarget) {
        // 1:1 채팅
        socket.emit('private-message', {
            targetUsername: currentChatTarget,
            message: message
        });
    } else {
        // 전체 채팅
        socket.emit('chat-message', { message });
    }

    messageInput.value = '';
}

// 파일 업로드
fileInput.addEventListener('change', async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) {
        fileInput.value = '';
        return;
    }

    if (!currentUsername) {
        addSystemMessage('⚠️ 먼저 사용자 이름을 설정해주세요.');
        fileInput.value = '';
        usernameInput.focus();
        return;
    }

    if (!socket || !socket.connected) {
        if (socket && socket.connecting) {
            addSystemMessage('⏳ 서버 연결 중... 잠시만 기다려주세요.');
            fileInput.value = '';
            return;
        }
        addSystemMessage('⚠️ 서버에 연결되지 않았습니다. 잠시 후 다시 시도해주세요.');
        fileInput.value = '';
        return;
    }

    // 파일 선택 정보 표시
    selectedFiles = files;
    const fileNames = files.map(f => f.name).join(', ');
    fileInfo.textContent = `업로드 중: ${fileNames}`;
    fileInfo.style.color = '#667eea';

    // 각 파일 업로드
    for (const file of files) {
        const formData = new FormData();
        formData.append('file', file);

        try {
            const response = await fetch('/upload', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: '알 수 없는 오류' }));
                throw new Error(errorData.error || `업로드 실패 (${response.status})`);
            }

            const data = await response.json();
            socket.emit('file-uploaded', {
                filename: data.filename,
                originalName: data.originalName,
                size: data.size,
                path: data.path
            });
            fileInfo.textContent = `${file.name} 업로드 완료!`;
            fileInfo.style.color = '#28a745';
            addSystemMessage(`✅ ${file.name} 파일이 업로드되었습니다.`);
            setTimeout(() => {
                fileInfo.textContent = '';
            }, 3000);
        } catch (error) {
            console.error('파일 업로드 오류:', error);
            const errorMsg = error.message || '알 수 없는 오류';
            fileInfo.textContent = `${file.name} 업로드 실패`;
            fileInfo.style.color = '#dc3545';
            addSystemMessage(`⚠️ ${file.name}: ${errorMsg}`);
        }
    }

    fileInput.value = '';
});

// 채팅 메시지 수신
socket.on('chat-message', (data) => {
    // 1:1 채팅 중이면 전체 채팅 메시지는 표시하지 않음
    if (currentChatTarget) {
        return;
    }
    const isOwn = data.username === currentUsername;
    addMessage(data.username, data.message, data.timestamp, isOwn);
});

// 파일 업로드 알림 수신
socket.on('file-uploaded', (data) => {
    const isOwn = data.username === currentUsername;
    addFileMessage(data.username, data.originalName, data.size, data.path, data.timestamp, isOwn);
});

// 사용자 목록 업데이트
socket.on('users-list', (users) => {
    // 디버깅: 사용자 목록 수신 로그
    console.log('📋 사용자 목록 수신:', users, '현재 사용자:', currentUsername, '대기 중인 사용자:', pendingUsername);

    // 폴백 로직: 사용자 이름이 설정되지 않았지만 대기 중인 사용자 이름이 목록에 있으면 자동 설정
    if (!currentUsername && pendingUsername && users.includes(pendingUsername)) {
        console.log('✅ 폴백 로직: 사용자 목록에서 사용자 이름 확인, 자동 설정:', pendingUsername);
        currentUsername = pendingUsername;
        pendingUsername = null;
        usernameInput.disabled = true;
        setUsernameBtn.textContent = '나가기';
        setUsernameBtn.disabled = false;
        addSystemMessage(`✅ 환영합니다, ${currentUsername}님! (자동 설정됨)`);
        messageInput.focus();
    }

    // 사용자 이름이 설정되지 않은 경우 목록 표시 안 함
    if (!currentUsername) {
        usersList.innerHTML = '';
        console.log('⚠️ 사용자 이름이 설정되지 않아 목록을 표시하지 않습니다.');
        return;
    }

    usersList.innerHTML = '';

    // 다른 사용자만 필터링
    const otherUsers = users.filter(user => user && user !== currentUsername);

    console.log('전체 사용자:', users, '다른 사용자 (필터링 후):', otherUsers);

    if (otherUsers.length === 0) {
        // 다른 사용자가 없는 경우
        const li = document.createElement('li');
        li.textContent = '온라인 사용자가 없습니다';
        li.style.opacity = '0.6';
        li.style.fontStyle = 'italic';
        usersList.appendChild(li);
        console.log('ℹ️ 다른 사용자가 없습니다.');
        return;
    }

    otherUsers.forEach(user => {
        if (!user) return; // 빈 값 제외

        const li = document.createElement('li');
        li.textContent = user;
        li.className = 'user-item';
        if (currentChatTarget === user) {
            li.classList.add('active');
        }

        // 더블클릭 이벤트 추가
        li.addEventListener('dblclick', () => {
            openPrivateChat(user);
        });

        // 클릭 시에도 활성화 표시
        li.addEventListener('click', () => {
            // 이미 활성화된 항목 클릭 시 전체 채팅으로 전환
            if (currentChatTarget === user) {
                openPublicChat();
            } else {
                openPrivateChat(user);
            }
        });

        usersList.appendChild(li);
    });

});

// 사용자 이름 설정 성공 알림 (전역 핸들러)
// 주의: 일회성 핸들러가 먼저 실행될 수 있으므로, 이미 처리된 경우 무시
socket.on('username-set-success', (data) => {
    console.log('✅ 사용자 이름 설정 성공 (전역 핸들러):', data.username);
    console.log('   현재 사용자 이름:', currentUsername);

    // 이미 일회성 핸들러에서 처리되었는지 확인
    // (일회성 핸들러가 먼저 실행되어 currentUsername이 이미 설정되었을 수 있음)
    // 또는 입력 필드가 비활성화되어 있으면 이미 처리된 것으로 간주
    if (currentUsername === data.username || usernameInput.disabled) {
        console.log('   이미 일회성 핸들러에서 처리됨, 전역 핸들러 스킵');
        return;
    }

    // UI 업데이트
    currentUsername = data.username;
    usernameInput.disabled = true;
    setUsernameBtn.textContent = '나가기';
    setUsernameBtn.disabled = false;
    addSystemMessage(`✅ 환영합니다, ${data.username}님!`);
    messageInput.focus();

    // 사용자 목록 요청 (즉시 + 지연)
    socket.emit('request-users-list');
    setTimeout(() => {
        if (socket.connected) {
            socket.emit('request-users-list');
        }
    }, 500);
    setTimeout(() => {
        if (socket.connected) {
            socket.emit('request-users-list');
        }
    }, 2000);
});

// 사용자 이름 중복 알림 (전역 핸들러)
// 주의: 일회성 핸들러가 먼저 실행될 수 있으므로, 이미 처리된 경우 무시
socket.on('username-taken', (data) => {
    console.log('⚠️ 사용자 이름 중복 (전역 핸들러):', data.username);

    // 이미 일회성 핸들러에서 처리되었는지 확인
    // 입력 필드가 비활성화되어 있으면 이미 성공적으로 처리된 것으로 간주
    // 또는 버튼이 '입장 중...'이 아니면 이미 처리된 것으로 간주
    if (usernameInput.disabled || setUsernameBtn.textContent !== '입장 중...') {
        console.log('   이미 일회성 핸들러에서 처리됨, 전역 핸들러 스킵');
        return;
    }

    addSystemMessage(`⚠️ 사용자 이름 "${data.username}"이(가) 이미 사용 중입니다. 다른 이름을 사용해주세요.`);
    usernameInput.disabled = false;
    setUsernameBtn.disabled = false;
    setUsernameBtn.textContent = '입장';
    currentUsername = '';
    usernameInput.focus();
});

// 사용자 입장/퇴장 알림
socket.on('user-joined', (username) => {
    addSystemMessage(`${username}님이 입장했습니다.`);
});

socket.on('user-left', (username) => {
    addSystemMessage(`${username}님이 퇴장했습니다.`);
});

// 메시지 추가 함수
function addMessage(username, message, timestamp, isOwn) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;

    const time = new Date(timestamp).toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit'
    });

    messageDiv.innerHTML = `
        <div class="message-header">${username}</div>
        <div class="message-content">${escapeHtml(message)}</div>
        <div class="message-time">${time}</div>
    `;

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// 파일 메시지 추가 함수
function addFileMessage(username, filename, size, path, timestamp, isOwn) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;

    const time = new Date(timestamp).toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit'
    });

    const sizeStr = formatFileSize(size);

    messageDiv.innerHTML = `
        <div class="message-header">${username}</div>
        <div class="file-message ${isOwn ? 'own' : ''}">
            <div class="file-icon">📎</div>
            <div class="file-info">
                <div class="file-name">${escapeHtml(filename)}</div>
                <div class="file-size">${sizeStr}</div>
            </div>
            <a href="${path}" download="${filename}" class="download-btn">다운로드</a>
        </div>
        <div class="message-time">${time}</div>
    `;

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// 시스템 메시지 추가 함수
function addSystemMessage(message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'system-message';

    // 메시지 타입에 따라 클래스 추가
    if (message.includes('⚠️')) {
        messageDiv.className += ' warning';
    } else if (message.includes('✅')) {
        messageDiv.className += ' success';
    }

    messageDiv.textContent = message;
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// HTML 이스케이프 함수
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// 파일 크기 포맷 함수
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

// 1:1 채팅 시작
function openPrivateChat(targetUsername) {
    currentChatTarget = targetUsername;
    updateChatHeader();
    updateUsersListHighlight();
    addSystemMessage(`💬 ${targetUsername}님과의 1:1 채팅을 시작합니다.`);
}

// 전체 채팅으로 전환
function openPublicChat() {
    currentChatTarget = null;
    updateChatHeader();
    updateUsersListHighlight();
    addSystemMessage('💬 전체 채팅방으로 전환했습니다.');
}

// 전체 채팅으로 전환 버튼 이벤트 설정
const backToPublicChatBtn = document.getElementById('backToPublicChat');
if (backToPublicChatBtn) {
    backToPublicChatBtn.addEventListener('click', openPublicChat);
}

// 채팅 헤더 업데이트
function updateChatHeader() {
    const chatHeader = document.querySelector('.chat-header h1');
    const chatModeIndicator = document.getElementById('chatModeIndicator');

    if (currentChatTarget) {
        chatHeader.textContent = `💬 ${currentChatTarget}님과의 대화`;
        if (chatModeIndicator) {
            chatModeIndicator.style.display = 'block';
        }
    } else {
        chatHeader.textContent = 'New-Chat';
        if (chatModeIndicator) {
            chatModeIndicator.style.display = 'none';
        }
    }
}

// 사용자 목록 하이라이트 업데이트
function updateUsersListHighlight() {
    const userItems = document.querySelectorAll('.user-item');
    userItems.forEach(item => {
        if (item.textContent === currentChatTarget) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
}

// 개인 메시지 수신
socket.on('private-message', (data) => {
    const isOwn = false; // 받은 메시지
    addPrivateMessage(data.from, data.message, data.timestamp, isOwn);
});

// 개인 메시지 전송 확인
socket.on('private-message-sent', (data) => {
    const isOwn = true; // 보낸 메시지
    addPrivateMessage(data.to, data.message, data.timestamp, isOwn, true);
});

// 개인 메시지 오류
socket.on('private-message-error', (data) => {
    addSystemMessage(`⚠️ ${data.error}`);
});

// 개인 메시지 추가 함수
function addPrivateMessage(username, message, timestamp, isOwn, isSent = false) {
    // 1:1 채팅 대상이 아니면 무시
    if (currentChatTarget && currentChatTarget !== username && !isSent) {
        return; // 다른 사용자로부터 온 메시지는 현재 채팅 대상이 아니면 표시 안 함
    }
    if (isSent && currentChatTarget !== username) {
        return; // 보낸 메시지도 현재 채팅 대상이 아니면 표시 안 함
    }

    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : 'other'}`;

    const time = new Date(timestamp).toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit'
    });

    const displayName = isSent ? `${username}님에게` : username;

    messageDiv.innerHTML = `
        <div class="message-header">${displayName}</div>
        <div class="message-content">${escapeHtml(message)}</div>
        <div class="message-time">${time}</div>
    `;

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

