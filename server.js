const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);

// Socket.io CORS 설정 - 모든 IP에서 접속 허용
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"],
    credentials: true
  },
  pingTimeout: 60000,  // TailScale 연결을 위해 타임아웃 증가 (기본값: 5000)
  pingInterval: 25000,  // 핑 간격 증가 (기본값: 25000)
  transports: ['websocket', 'polling'],
  allowEIO3: true
});

// 업로드된 파일 저장 디렉토리
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Multer 설정 - 파일 업로드 처리
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}-${file.originalname}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB 제한
});

// CORS 설정 - 모든 IP에서 접속 허용
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  
  // Content Security Policy 헤더 추가 (Electron 보안 경고 해결)
  // 로컬 네트워크와 Socket.io를 허용하되, 외부 스크립트는 차단
  const csp = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // Socket.io와 동적 스크립트를 위해 필요
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self' ws: wss: http://localhost:* http://127.0.0.1:* http://192.168.*:* http://10.*:* http://100.*:* http://172.16.*:* http://172.17.*:* http://172.18.*:* http://172.19.*:* http://172.20.*:* http://172.21.*:* http://172.22.*:* http://172.23.*:* http://172.24.*:* http://172.25.*:* http://172.26.*:* http://172.27.*:* http://172.28.*:* http://172.29.*:* http://172.30.*:* http://172.31.*:*",
    "frame-ancestors 'none'"
  ].join('; ');
  
  res.header('Content-Security-Policy', csp);
  next();
});

// 요청 로깅 미들웨어
app.use((req, res, next) => {
  console.log(`${new Date().toLocaleTimeString()} - ${req.method} ${req.path} (${req.ip})`);
  next();
});

// 정적 파일 제공
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(uploadsDir));

// 서버 정보 API (클라이언트가 서버 정보를 가져올 수 있도록)
app.get('/api/server-info', (req, res) => {
  const effectivePublicIP = externalConfig.publicIPOverride || publicIP;
  const isTailScaleIP = localIP && localIP.startsWith('100.');
  res.json({
    localIP: localIP,
    publicIP: effectivePublicIP,
    port: PORT,
    localURL: `http://${localIP}:${PORT}`,
    publicURL: `http://${effectivePublicIP}:${PORT}`,
    forcePublicIP: externalConfig.forcePublicIP === true,
    allowLocalFallback: externalConfig.allowLocalFallback !== false,
    isTailScale: isTailScaleIP,
    useTailScale: externalConfig.useTailScale !== false
  });
});

// 클라이언트 IP 추출 함수
function getClientIP(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
         req.headers['x-real-ip'] ||
         req.connection?.remoteAddress ||
         req.socket?.remoteAddress ||
         req.ip ||
         'unknown';
}

// 루트 경로 처리 - 서버 정보를 HTML에 주입
app.get('/', (req, res) => {
  const clientIP = getClientIP(req);
  const requestHost = req.get('host') || req.headers.host || 'unknown';
  
  console.log(`📥 접속 요청 - 클라이언트 IP: ${clientIP}, Host: ${requestHost}`);
  
  // HTML 파일 읽기
  const htmlPath = path.join(__dirname, 'public', 'index.html');
  fs.readFile(htmlPath, 'utf8', (err, data) => {
    if (err) {
      console.error('HTML 파일 읽기 오류:', err);
      return res.status(500).send('서버 오류');
    }
    
    // TailScale IP 감지 (100.x.x.x)
    const isTailScaleIP = localIP && localIP.startsWith('100.');
    
    // 클라이언트 네트워크 추정 (로그용)
    let isLocalNetwork = false;
    let isTailScaleClient = false;
    
    if (clientIP && clientIP !== 'unknown') {
      isTailScaleClient = clientIP.startsWith('100.');
      isLocalNetwork = isTailScaleClient ||
                       clientIP.startsWith('192.168.') ||
                       clientIP.startsWith('10.') ||
                       (clientIP.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./) !== null);
    }
    if (!isLocalNetwork && requestHost && requestHost !== 'unknown') {
      const hostIP = requestHost.split(':')[0];
      isTailScaleClient = hostIP.startsWith('100.');
      isLocalNetwork = isTailScaleClient ||
                       hostIP === localIP ||
                       hostIP.startsWith('192.168.') ||
                       hostIP.startsWith('10.') ||
                       (hostIP.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./) !== null);
    }
    
    const effectivePublicIP = externalConfig.publicIPOverride || publicIP;
    const localURL = `http://${localIP}:${PORT}`;
    const publicURLValue = `http://${effectivePublicIP}:${PORT}`;
    const forcePublic = externalConfig.forcePublicIP === true;
    const allowLocalFallback = externalConfig.allowLocalFallback !== false;
    const useTailScale = externalConfig.useTailScale !== false; // 기본값: true

    // TailScale IP가 감지되면 우선 사용
    let targetServerURL;
    if (isTailScaleIP && useTailScale) {
      targetServerURL = localURL; // TailScale IP 사용
      console.log(`🔷 TailScale IP 감지됨: ${localIP}`);
    } else if (forcePublic) {
      targetServerURL = publicURLValue;
    } else if (isLocalNetwork && allowLocalFallback) {
      targetServerURL = localURL;
    } else {
      targetServerURL = publicURLValue;
    }
    
    console.log(`🌐 접속 대상 URL: ${targetServerURL}`);
    console.log(`   클라이언트 IP: ${clientIP}, 요청 Host: ${requestHost}`);
    console.log(`   네트워크 추정: ${isLocalNetwork ? '같은 네트워크' : '다른 네트워크(추정)'}`);
    console.log(`   설정 - forcePublicIP: ${forcePublic}, allowLocalFallback: ${allowLocalFallback}`);
    
    // 서버 정보를 JavaScript 변수로 주입 (리다이렉트)
    const serverInfoScript = `
      <script>
        (function() {
          // 서버 정보 (서버에서 주입)
          window.SERVER_INFO = {
            localIP: '${localIP}',
            publicIP: '${effectivePublicIP}',
            port: ${PORT},
            localURL: '${localURL}',
            publicURL: '${publicURLValue}',
            targetURL: '${targetServerURL}',
            forcedURL: '${forcePublic ? publicURLValue : ''}',
            clientIP: '${clientIP}',
            forcePublicIP: ${forcePublic},
            allowLocalFallback: ${allowLocalFallback},
            isTailScale: ${isTailScaleIP},
            useTailScale: ${useTailScale}
          };
          
          window.TARGET_SERVER_URL = '${targetServerURL}';
          
          console.log('🌐 서버 정보:', window.SERVER_INFO);
          console.log('🌐 목표 서버 URL:', window.TARGET_SERVER_URL);
          console.log('🌐 현재 접속 주소:', window.location.origin);
          
          // 현재 주소가 올바른 서버 IP가 아니면 즉시 리다이렉트
          const currentOrigin = window.location.origin;
          const targetOrigin = window.TARGET_SERVER_URL;
          
          if (currentOrigin !== targetOrigin) {
            console.log('🔄 올바른 서버 주소로 리다이렉트:', targetOrigin);
            console.log('   현재:', currentOrigin);
            console.log('   목표:', targetOrigin);
            
            // 즉시 리다이렉트 (replace 사용하여 히스토리에 남기지 않음)
            window.location.replace(targetOrigin);
          } else {
            console.log('✅ 올바른 서버 주소로 접속 중');
          }
        })();
      </script>
    `;
    
    // </head> 태그 앞에 서버 정보 스크립트 삽입
    const modifiedHTML = data.replace('</head>', serverInfoScript + '</head>');
    res.send(modifiedHTML);
  });
});

// 파일 업로드 API
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: '파일이 업로드되지 않았습니다.' });
  }

  try {
    res.json({
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      path: `/uploads/${req.file.filename}`
    });
  } catch (error) {
    console.error('파일 업로드 처리 오류:', error);
    res.status(500).json({ error: '파일 처리 중 오류가 발생했습니다.' });
  }
});

// 에러 핸들러
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: '파일 크기는 50MB를 초과할 수 없습니다.' });
    }
    return res.status(400).json({ error: '파일 업로드 오류: ' + err.message });
  }
  console.error('서버 오류:', err);
  res.status(500).json({ error: '서버 오류가 발생했습니다.' });
});

// 사용자 관리 (socket.id -> username)
const users = new Map();
// 사용자 이름으로 socket.id 찾기 (username -> socket.id)
const usernameToSocketId = new Map();

io.on('connection', (socket) => {
  // 클라이언트 IP 주소 정확하게 가져오기
  let clientIP = socket.handshake.address;
  if (clientIP && clientIP.startsWith('::ffff:')) {
    // IPv6-mapped IPv4 주소 변환
    clientIP = clientIP.replace('::ffff:', '');
  }
  if (!clientIP || clientIP === '::1' || clientIP === '127.0.0.1') {
    // localhost인 경우 실제 IP 확인 시도
    clientIP = socket.request.connection.remoteAddress ||
               socket.request.headers['x-forwarded-for'] ||
               socket.request.headers['x-real-ip'] ||
               '127.0.0.1';
    if (clientIP && clientIP.startsWith('::ffff:')) {
      clientIP = clientIP.replace('::ffff:', '');
    }
  }

  console.log(`✅ 사용자 연결: ${socket.id} (IP: ${clientIP})`);

  // 연결 확인 메시지 전송
  socket.emit('connected', { message: '서버에 연결되었습니다.' });

  // 연결 시 현재 온라인 사용자 목록 전송 (이름이 설정된 사용자만)
  const currentUsersList = Array.from(users.values());
  socket.emit('users-list', currentUsersList);

  // 연결 후 즉시 목록 재전송 (확실한 전달을 위해)
  setTimeout(() => {
    const usersList = Array.from(users.values());
    socket.emit('users-list', usersList);
  }, 500);

  // 추가 재전송 (네트워크 지연 대비)
  setTimeout(() => {
    const usersList = Array.from(users.values());
    if (usersList.length > 0) {
      socket.emit('users-list', usersList);
    }
  }, 2000);

  // 사용자 목록 요청 핸들러
  socket.on('request-users-list', () => {
    const currentUsersList = Array.from(users.values());
    console.log(`📋 사용자 목록 요청: ${socket.id} - 응답: ${currentUsersList.length}명`);
    // 요청한 클라이언트에게 직접 전송
    socket.emit('users-list', currentUsersList);
    // 모든 클라이언트에게도 목록 전송 (동기화)
    io.emit('users-list', currentUsersList);
  });

  // 사용자 이름 설정
  socket.on('set-username', (username) => {
    // 기존 사용자 이름이 있으면 제거
    const oldUsername = users.get(socket.id);
    if (oldUsername && oldUsername !== username) {
      usernameToSocketId.delete(oldUsername);
    }

    // 중복 사용자 이름 체크
    if (usernameToSocketId.has(username) && usernameToSocketId.get(username) !== socket.id) {
      socket.emit('username-taken', { username: username });
      return;
    }

    users.set(socket.id, username);
    usernameToSocketId.set(username, socket.id);

    const currentUsers = Array.from(users.values());
    console.log(`사용자 이름 설정: ${username} (총 ${currentUsers.length}명)`);
    console.log(`   Socket ID: ${socket.id}`);

    // 사용자 이름 설정 성공 확인 이벤트 전송
    console.log(`📤 username-set-success 이벤트 전송: ${username} (Socket ID: ${socket.id})`);
    socket.emit('username-set-success', { username: username });
    console.log(`✅ username-set-success 이벤트 전송 완료`);

    socket.broadcast.emit('user-joined', username);
    // 모든 사용자에게 업데이트된 목록 전송
    io.emit('users-list', currentUsers);

    // 전송 확인을 위해 약간의 지연 후 재전송
    setTimeout(() => {
      const updatedUsers = Array.from(users.values());
      if (updatedUsers.length !== currentUsers.length) {
        io.emit('users-list', updatedUsers);
      }
    }, 1000);
  });

  // 채팅 메시지 전송
  socket.on('chat-message', (data) => {
    const username = users.get(socket.id) || '익명';
    io.emit('chat-message', {
      username: username,
      message: data.message,
      timestamp: new Date().toISOString()
    });
  });

  // 개인 메시지 전송
  socket.on('private-message', (data) => {
    const senderUsername = users.get(socket.id) || '익명';
    const targetSocketId = usernameToSocketId.get(data.targetUsername);

    if (targetSocketId) {
      // 대상 사용자에게만 메시지 전송
      io.to(targetSocketId).emit('private-message', {
        from: senderUsername,
        message: data.message,
        timestamp: new Date().toISOString()
      });
      // 발신자에게도 확인 메시지 전송
      socket.emit('private-message-sent', {
        to: data.targetUsername,
        message: data.message,
        timestamp: new Date().toISOString()
      });
    } else {
      // 대상 사용자를 찾을 수 없음
      socket.emit('private-message-error', {
        error: `${data.targetUsername}님을 찾을 수 없습니다.`
      });
    }
  });

  // 파일 전송 알림
  socket.on('file-uploaded', (fileData) => {
    const username = users.get(socket.id) || '익명';
    io.emit('file-uploaded', {
      username: username,
      ...fileData,
      timestamp: new Date().toISOString()
    });
  });

  // 연결 해제
  // 나가기 이벤트 처리
  socket.on('leave-chat', () => {
    const username = users.get(socket.id);
    if (username) {
      console.log(`👋 사용자 나가기: ${username} (socket.id: ${socket.id})`);
      users.delete(socket.id);
      usernameToSocketId.delete(username);

      // 모든 클라이언트에게 사용자 목록 업데이트 전송
      const currentUsersList = Array.from(users.values());
      io.emit('users-list', currentUsersList);
      io.emit('user-left', { username });

    }
  });

  socket.on('disconnect', () => {
    const username = users.get(socket.id);
    if (username) {
      users.delete(socket.id);
      usernameToSocketId.delete(username);
      const remainingUsers = Array.from(users.values());
      console.log(`사용자 연결 해제: ${username} (남은 사용자: ${remainingUsers.length}명)`);
      socket.broadcast.emit('user-left', username);
      io.emit('users-list', remainingUsers);
    }
  });
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0'; // 모든 네트워크 인터페이스에서 리스닝

// 특정 IP 주소 설정 (환경 변수로 지정 가능)
const SPECIFIC_IP = process.env.SERVER_IP || '192.168.0.23';

// 네트워크 IP 주소 가져오기
function getLocalIP() {
  // 특정 IP가 설정되어 있으면 우선 사용
  if (SPECIFIC_IP && SPECIFIC_IP !== 'auto') {
    return SPECIFIC_IP;
  }

  const os = require('os');
  const interfaces = os.networkInterfaces();
  const preferredIPs = [];
  const otherIPs = [];
  
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      // IPv4이고 내부 IP가 아닌 경우
      if (iface.family === 'IPv4' && !iface.internal) {
        const addr = iface.address;
        
        // TailScale IP (100.x.x.x)를 최우선으로 선택
        if (addr.startsWith('100.')) {
          preferredIPs.push({ address: addr, name: name, priority: 0 });
        }
        // 192.168.x.x를 다음 우선순위로
        else if (addr.startsWith('192.168.')) {
          preferredIPs.push({ address: addr, name: name, priority: 1 });
        }
        // 10.x.x.x를 다음 우선순위로
        else if (addr.startsWith('10.')) {
          preferredIPs.push({ address: addr, name: name, priority: 2 });
        }
        // 172.16-31.x.x (일반적인 사설 IP)
        else if (addr.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)) {
          preferredIPs.push({ address: addr, name: name, priority: 3 });
        }
        // 172.17.x.x는 Docker/VPN일 수 있으므로 낮은 우선순위
        else if (addr.startsWith('172.17.')) {
          otherIPs.push({ address: addr, name: name });
        }
        // 기타 사설 IP
        else {
          otherIPs.push({ address: addr, name: name });
        }
      }
    }
  }
  
  // 우선순위가 높은 IP 반환 (TailScale IP 최우선)
  if (preferredIPs.length > 0) {
    preferredIPs.sort((a, b) => a.priority - b.priority);
    return preferredIPs[0].address;
  }
  
  // 우선 IP가 없으면 다른 IP 중 첫 번째 반환
  if (otherIPs.length > 0) {
    return otherIPs[0].address;
  }
  
  return 'localhost';
}

// 외부 IP 주소 가져오기 (비동기)
function getPublicIP(callback) {
  const https = require('https');
  const options = {
    hostname: 'api.ipify.org',
    port: 443,
    path: '/?format=json',
    method: 'GET',
    timeout: 5000
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => {
      data += chunk;
    });
    res.on('end', () => {
      try {
        const result = JSON.parse(data);
        callback(null, result.ip);
      } catch (e) {
        callback(e, null);
      }
    });
  });

  req.on('error', (err) => {
    callback(err, null);
  });

  req.on('timeout', () => {
    req.destroy();
    callback(new Error('Timeout'), null);
  });

  req.end();
}

// 외부 접속 설정 로드
const externalConfigPath = path.join(__dirname, 'external-access-config.json');
let externalConfig = {
  forcePublicIP: false,
  publicIPOverride: '',
  allowLocalFallback: true,
  useTailScale: true  // TailScale IP 자동 사용 (기본값: true)
};

if (fs.existsSync(externalConfigPath)) {
  try {
    const configData = fs.readFileSync(externalConfigPath, 'utf8');
    const parsed = JSON.parse(configData);
    externalConfig = { ...externalConfig, ...parsed };
    console.log('✅ 외부 접속 설정 로드:', externalConfig);
  } catch (err) {
    console.log('⚠️ 외부 접속 설정 읽기 실패, 기본값 사용:', err.message);
  }
} else {
  try {
    fs.writeFileSync(externalConfigPath, JSON.stringify(externalConfig, null, 2), 'utf8');
    console.log('✅ 기본 외부 접속 설정 파일 생성:', externalConfigPath);
  } catch (err) {
    console.log('⚠️ 외부 접속 설정 파일 생성 실패:', err.message);
  }
}

const localIP = getLocalIP();
let publicIP = externalConfig.publicIPOverride || '59.10.19.231'; // 기본 공인 IP 주소 (자동 감지 실패 시 사용)

if (externalConfig.publicIPOverride) {
  console.log(`ℹ️ 공인 IP 수동 설정 사용: ${publicIP}`);
} else {
  // 외부 IP 자동 감지 시도
  getPublicIP((err, ip) => {
    if (!err && ip) {
      publicIP = ip;
      console.log(`✅ 외부 IP 자동 감지: ${publicIP}`);
    } else {
      console.log(`⚠️ 외부 IP 자동 감지 실패, 기본값 사용: ${publicIP}`);
      console.log(`   (수동으로 설정하려면 external-access-config.json의 publicIPOverride 값을 설정하세요)`);
    }
  });
}

// 포트 사용 여부 확인
const net = require('net');
const serverCheck = net.createServer();

serverCheck.once('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ 오류: 포트 ${PORT}가 이미 사용 중입니다.`);
    console.error(`\n해결 방법:`);
    console.error(`1. 작업 관리자에서 "node.exe" 프로세스 확인`);
    console.error(`2. CMD에서 다음 명령어 실행: netstat -ano | findstr :${PORT}`);
    console.error(`3. 포트를 사용하는 프로세스 종료 후 다시 시도`);
    console.error(`4. 또는 다른 포트 사용: PORT=3001 node server.js\n`);
    process.exit(1);
  }
});

serverCheck.once('listening', () => {
  serverCheck.close();
  
  // 실제 서버 시작
  server.listen(PORT, HOST, () => {
    console.log(`✅ 서버가 포트 ${PORT}에서 실행 중입니다.`);
    console.log(`✅ 서버가 모든 네트워크 인터페이스(${HOST})에서 리스닝 중입니다.`);
    
    // TailScale IP를 파일에 저장 (Electron 앱이 읽을 수 있도록)
    if (localIP && localIP.startsWith('100.')) {
      const tailScaleInfoPath = path.join(__dirname, 'tailscale-info.json');
      try {
        const tailScaleInfo = {
          tailScaleIP: localIP,
          port: PORT,
          url: `http://${localIP}:${PORT}`,
          detectedAt: new Date().toISOString()
        };
        fs.writeFileSync(tailScaleInfoPath, JSON.stringify(tailScaleInfo, null, 2), 'utf8');
        console.log(`🔷 TailScale IP 정보 저장: ${tailScaleInfoPath}`);
      } catch (err) {
        console.log('⚠️ TailScale IP 정보 저장 실패:', err.message);
      }
    }
    
    // 모든 네트워크 인터페이스 정보 표시
    const os = require('os');
    const interfaces = os.networkInterfaces();
    const networkIPs = [];
    
    console.log(`\n📡 네트워크 인터페이스 정보:`);
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          networkIPs.push(iface.address);
          console.log(`   - ${name}: ${iface.address}`);
        }
      }
    }
    
    // TailScale IP 확인
    const tailScaleIP = networkIPs.find(ip => ip.startsWith('100.'));
    const isTailScaleDetected = localIP && localIP.startsWith('100.');
    
    console.log(`\n📍 접속 주소:`);
    console.log(`   - 로컬: http://localhost:${PORT}`);
    console.log(`   - 로컬(IPv4): http://127.0.0.1:${PORT}`);
    if (isTailScaleDetected) {
      console.log(`   - 🔷 TailScale: http://${localIP}:${PORT} [권장 - 외부 접속용]`);
    }
    if (localIP && localIP !== 'localhost' && !isTailScaleDetected) {
      console.log(`   - 같은 네트워크: http://${localIP}:${PORT}`);
    }
    if (networkIPs.length > 0) {
      networkIPs.forEach(ip => {
        if (ip !== localIP && !ip.startsWith('100.')) {
          console.log(`   - 네트워크: http://${ip}:${PORT}`);
        }
      });
    }
    if (!isTailScaleDetected) {
      console.log(`   - 다른 지역 (공인 IP): http://${publicIP}:${PORT}`);
    }
    
    console.log(`\n💡 다른 컴퓨터에서 접속 방법:`);
    
    // TailScale이 감지되면 우선 표시
    if (isTailScaleDetected) {
      console.log(`   - 🔷 TailScale (외부 접속 권장):`);
      console.log(`     → http://${localIP}:${PORT}`);
      console.log(`     → 다른 컴퓨터에도 TailScale 설치 후 같은 계정으로 로그인 필요`);
      console.log(`     → 포트 포워딩 불필요`);
    }
    
    console.log(`   - 같은 게이트웨이(같은 네트워크):`);
    
    // 192.168.x.x IP를 우선 표시 (TailScale이 아닌 경우)
    const mainIP = !isTailScaleDetected ? (
      networkIPs.find(ip => ip.startsWith('192.168.')) || 
      networkIPs.find(ip => ip.startsWith('10.')) ||
      (localIP && localIP !== 'localhost' ? localIP : null)
    ) : null;
    
    if (mainIP) {
      console.log(`     → [권장] http://${mainIP}:${PORT}`);
    }
    
    // 다른 IP들도 표시 (참고용)
    if (networkIPs.length > 0) {
      networkIPs.forEach(ip => {
        if (ip !== mainIP) {
          const note = ip.startsWith('172.17.') ? ' (Docker/VPN일 수 있음)' : '';
          console.log(`     → http://${ip}:${PORT}${note}`);
        }
      });
    }
    
    if (!mainIP && localIP && localIP !== 'localhost') {
      console.log(`     → http://${localIP}:${PORT}`);
    }
    
    if (!mainIP && networkIPs.length === 0) {
      console.log(`     → 네트워크 IP를 확인할 수 없습니다.`);
    }
    
    console.log(`   - 다른 게이트웨이(다른 네트워크): http://${publicIP}:${PORT}`);
    
    console.log(`\n⚠️ 다른 컴퓨터에서 접속이 안 되는 경우:`);
    console.log(`   1. 같은 네트워크인지 확인:`);
    console.log(`      → 서버 컴퓨터와 같은 Wi-Fi/유선 네트워크에 연결되어 있는지 확인`);
    console.log(`      → 서버 IP: ${localIP || '확인 필요'}`);
    console.log(`      → 클라이언트 IP가 192.168.0.x로 시작하면 같은 네트워크입니다`);
    console.log(`   2. 다른 네트워크에서 접속하려면:`);
    console.log(`      → 라우터에서 포트 포워딩 설정 필요 (포트 ${PORT} → ${localIP}:${PORT})`);
    console.log(`      → 공인 IP로 접속: http://${publicIP}:${PORT}`);
    console.log(`      → PORT-FORWARDING-GUIDE.md 파일 참고`);
    console.log(`   3. 방화벽 설정 확인:`);
    console.log(`      → setup-firewall.bat 파일을 관리자 권한으로 실행`);
    console.log(`      → 또는 check-network.bat로 진단 실행`);
    
    console.log(`\n🔧 진단 도구:`);
    console.log(`   - check-network.bat: 네트워크 상태 진단`);
    console.log(`   - test-connection.bat [IP]: 특정 IP로 연결 테스트`);
    console.log(`   - setup-port-forwarding.bat: 포트 포워딩 설정 안내`);
    
    console.log(`\n📌 참고:`);
    console.log(`   - 같은 게이트웨이: 포트 포워딩 없이 접속 가능`);
    console.log(`   - 다른 게이트웨이: 포트 포워딩 필수`);
    console.log(`\n🔍 서버 상태: 정상 실행 중`);
  });
});

serverCheck.once('error', (err) => {
  if (err.code !== 'EADDRINUSE') {
    // 다른 오류인 경우 그냥 서버 시작 시도
    server.listen(PORT, HOST, () => {
      console.log(`✅ 서버가 포트 ${PORT}에서 실행 중입니다.`);
      console.log(`✅ 서버가 모든 네트워크 인터페이스(${HOST})에서 리스닝 중입니다.`);
      
      // 모든 네트워크 인터페이스 정보 표시
      const os = require('os');
      const interfaces = os.networkInterfaces();
      const networkIPs = [];
      
      console.log(`\n📡 네트워크 인터페이스 정보:`);
      for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
          if (iface.family === 'IPv4' && !iface.internal) {
            networkIPs.push(iface.address);
            console.log(`   - ${name}: ${iface.address}`);
          }
        }
      }
      
      console.log(`\n📍 접속 주소:`);
      console.log(`   - 로컬: http://localhost:${PORT}`);
      console.log(`   - 로컬(IPv4): http://127.0.0.1:${PORT}`);
      if (localIP && localIP !== 'localhost') {
        console.log(`   - 같은 네트워크: http://${localIP}:${PORT}`);
      }
      if (networkIPs.length > 0) {
        networkIPs.forEach(ip => {
          if (ip !== localIP) {
            console.log(`   - 네트워크: http://${ip}:${PORT}`);
          }
        });
      }
      console.log(`   - 다른 지역 (공인 IP): http://${publicIP}:${PORT}`);
      
      console.log(`\n💡 다른 컴퓨터에서 접속 방법:`);
      console.log(`   - 같은 게이트웨이(같은 네트워크):`);
      
      // 192.168.x.x IP를 우선 표시
      const mainIP = networkIPs.find(ip => ip.startsWith('192.168.')) || 
                     networkIPs.find(ip => ip.startsWith('10.')) ||
                     (localIP && localIP !== 'localhost' ? localIP : null);
      
      if (mainIP) {
        console.log(`     → [권장] http://${mainIP}:${PORT}`);
      }
      
      // 다른 IP들도 표시 (참고용)
      if (networkIPs.length > 0) {
        networkIPs.forEach(ip => {
          if (ip !== mainIP) {
            const note = ip.startsWith('172.17.') ? ' (Docker/VPN일 수 있음)' : '';
            console.log(`     → http://${ip}:${PORT}${note}`);
          }
        });
      }
      
      if (!mainIP && localIP && localIP !== 'localhost') {
        console.log(`     → http://${localIP}:${PORT}`);
      }
      
      if (!mainIP && networkIPs.length === 0) {
        console.log(`     → 네트워크 IP를 확인할 수 없습니다.`);
      }
      
      console.log(`   - 다른 게이트웨이(다른 네트워크): http://${publicIP}:${PORT}`);
      
      console.log(`\n⚠️ 다른 컴퓨터에서 접속이 안 되는 경우:`);
      console.log(`   1. 방화벽 설정 확인:`);
      console.log(`      → setup-firewall.bat 파일을 관리자 권한으로 실행`);
      console.log(`      → 또는 check-network.bat로 진단 실행`);
      console.log(`   2. 같은 네트워크인지 확인:`);
      console.log(`      → 서버 컴퓨터와 같은 Wi-Fi/유선 네트워크에 연결되어 있는지 확인`);
      console.log(`   3. 다른 네트워크에서 접속하려면:`);
      console.log(`      → 라우터에서 포트 포워딩 설정 필요 (포트 ${PORT} → ${localIP}:${PORT})`);
      console.log(`      → PORT-FORWARDING-GUIDE.md 파일 참고`);
      
      console.log(`\n🔧 진단 도구:`);
      console.log(`   - check-network.bat: 네트워크 상태 진단`);
      console.log(`   - test-connection.bat [IP]: 특정 IP로 연결 테스트`);
      
      console.log(`\n📌 참고:`);
      console.log(`   - 같은 게이트웨이: 포트 포워딩 없이 접속 가능`);
      console.log(`   - 다른 게이트웨이: 포트 포워딩 필수`);
      console.log(`\n🔍 서버 상태: 정상 실행 중`);
    });
  }
});

// 포트 확인 시작
serverCheck.listen(PORT, HOST);

