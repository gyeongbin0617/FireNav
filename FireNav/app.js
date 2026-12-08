const sensorManager = new SensorManager(400);

const canvas = document.getElementById('map-canvas');
const ctx = canvas.getContext('2d');
const statusBanner = document.getElementById('status-banner');
const targetExitEl = document.getElementById('target-exit');
const badgeEl = document.getElementById('connection-badge');

// 1층 평면도 이미지 비율 좌표 (0.0 ~ 1.0)
const nodes = {
  EXIT_1:     { x: 0.08, y: 0.22, label: '출구 1 (EXIT 1)', isExit: true },
  EXIT_2:     { x: 0.91, y: 0.22, label: '출구 2 (EXIT 2)', isExit: true },
  JUNCTION_1: { x: 0.08, y: 0.51, label: '갈림길 1' },
  CORRIDOR_L: { x: 0.22, y: 0.51, label: '복도 1(서)' },
  CORRIDOR_C: { x: 0.53, y: 0.51, label: '복도 1(중앙)' },
  CORRIDOR_R: { x: 0.76, y: 0.51, label: '복도 1(동)' },
  JUNCTION_2: { x: 0.91, y: 0.51, label: '갈림길 2' },
  CORRIDOR_2: { x: 0.53, y: 0.78, label: '복도 2' },

  // 교실 및 위험 구역
  ROOM_A1:    { x: 0.22, y: 0.28, label: 'A1 교실' },
  ROOM_A2:    { x: 0.39, y: 0.28, label: 'A2 교실' },
  DANGER_1:   { x: 0.56, y: 0.28, label: '위험 구역 1 (컴퓨터실)' },
  ROOM_SCI:   { x: 0.76, y: 0.28, label: '과학실' },
  ROOM_B1:    { x: 0.12, y: 0.72, label: 'B1 교실' },
  ROOM_B2:    { x: 0.25, y: 0.72, label: 'B2 교실' },
  ROOM_LIB:   { x: 0.41, y: 0.75, label: '도서실' },
  ROOM_MUSIC: { x: 0.65, y: 0.75, label: '음악실' },
  DANGER_2:   { x: 0.85, y: 0.75, label: '위험 구역 2' },
};

// 평면도 통로 연결 그래프
const edges = {
  EXIT_1:     ['JUNCTION_1'],
  EXIT_2:     ['JUNCTION_2'],
  JUNCTION_1: ['EXIT_1', 'CORRIDOR_L'],
  CORRIDOR_L: ['JUNCTION_1', 'ROOM_A1', 'ROOM_A2', 'ROOM_B1', 'ROOM_B2', 'CORRIDOR_C'],
  CORRIDOR_C: ['CORRIDOR_L', 'DANGER_1', 'ROOM_LIB', 'CORRIDOR_2', 'CORRIDOR_R'],
  CORRIDOR_R: ['CORRIDOR_C', 'ROOM_SCI', 'ROOM_MUSIC', 'DANGER_2', 'JUNCTION_2'],
  JUNCTION_2: ['CORRIDOR_R', 'EXIT_2'],
  CORRIDOR_2: ['CORRIDOR_C', 'ROOM_LIB', 'ROOM_MUSIC'],

  ROOM_A1:    ['CORRIDOR_L'],
  ROOM_A2:    ['CORRIDOR_L'],
  DANGER_1:   ['CORRIDOR_C'],
  ROOM_SCI:   ['CORRIDOR_R'],
  ROOM_B1:    ['CORRIDOR_L'],
  ROOM_B2:    ['CORRIDOR_L'],
  ROOM_LIB:   ['CORRIDOR_C', 'CORRIDOR_2'],
  ROOM_MUSIC: ['CORRIDOR_R', 'CORRIDOR_2'],
  DANGER_2:   ['CORRIDOR_R'],
};

let userNodeId = 'ROOM_LIB'; // 기본 내 위치 (도서실)
let isSettingLocation = false;
let simStep = 0;

// 화재 구역 및 인접 위험 복도를 피해서 가장 가까운 출구(EXIT 1 또는 EXIT 2) 탐색
function findSafePath(startId, blockedSet) {
  const queue = [[startId]];
  const visited = new Set([startId]);

  while (queue.length > 0) {
    const path = queue.shift();
    const current = path[path.length - 1];

    if (nodes[current].isExit && !blockedSet.has(current)) {
      return path;
    }

    for (const next of edges[current] || []) {
      if (!visited.has(next) && !blockedSet.has(next)) {
        visited.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}

function renderMap() {
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width;
  canvas.height = rect.height;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const blockedSet = sensorManager.getBlockedNodes();

  // 1) 화재 발생 시 최적 안전 대피 경로 표시
  if (sensorManager.hasAnyFire()) {
    const safePath = findSafePath(userNodeId, blockedSet);
    if (safePath && safePath.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      safePath.forEach((id, idx) => {
        const px = nodes[id].x * canvas.width;
        const py = nodes[id].y * canvas.height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      const exitNode = nodes[safePath[safePath.length - 1]];
      targetExitEl.textContent = `${exitNode.label} 방향 대피`;
    } else {
      targetExitEl.textContent = '⚠️ 인접 통로 차단 - 제자리 대기/구조 요청';
    }
  } else {
    targetExitEl.textContent = '대기 중 (정상)';
  }

  // 2) 선택 가능한 위치 포인트 표시 (위치 변경 모드일 때 강조)
  for (const [id, node] of Object.entries(nodes)) {
    const px = node.x * canvas.width;
    const py = node.y * canvas.height;

    ctx.beginPath();
    ctx.arc(px, py, isSettingLocation ? 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle = isSettingLocation ? 'rgba(14, 165, 233, 0.8)' : 'rgba(100, 116, 139, 0.35)';
    ctx.fill();
  }

  // 3) 감지된 위험 구역에 화재 아이콘 표시
  for (const blockedId of blockedSet) {
    const fNode = nodes[blockedId];
    if (!fNode) continue;
    const fx = fNode.x * canvas.width;
    const fy = fNode.y * canvas.height;

    ctx.beginPath();
    ctx.arc(fx, fy, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.35)';
    ctx.fill();

    ctx.font = '22px sans-serif';
    ctx.fillText('🔥', fx - 11, fy + 8);
  }

  // 4) 내 위치 마커 표시
  const uNode = nodes[userNodeId];
  const ux = uNode.x * canvas.width;
  const uy = uNode.y * canvas.height;

  ctx.beginPath();
  ctx.arc(ux, uy, 10, 0, Math.PI * 2);
  ctx.fillStyle = '#2563eb';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

function updateUI() {
  const { s1, s2, s3 } = sensorManager.values;
  document.getElementById('val-s1').textContent = s1;
  document.getElementById('val-s2').textContent = s2;
  document.getElementById('val-s3').textContent = s3;

  document.getElementById('box-s1').classList.toggle('alert', sensorManager.dangers.s1);
  document.getElementById('box-s2').classList.toggle('alert', sensorManager.dangers.s2);
  document.getElementById('box-s3').classList.toggle('alert', sensorManager.dangers.s3);

  if (sensorManager.hasAnyFire()) {
    const activeNames = [];
    if (sensorManager.dangers.s1) activeNames.push('위험 구역 1(컴퓨터실)');
    if (sensorManager.dangers.s2) activeNames.push('위험 구역 2');
    if (sensorManager.dangers.s3) activeNames.push('B2 교실');

    statusBanner.className = 'status-banner danger';
    statusBanner.textContent = `🚨 화재 경고! [${activeNames.join(', ')}] 감지 — 녹색 경로로 대피하세요!`;
  } else {
    statusBanner.className = 'status-banner safe';
    statusBanner.textContent = '✅ 현재 건물 내 화재 징후가 없습니다. (STATUS=NORMAL)';
  }

  renderMap();
}

// 아두이노 시리얼 데이터 파싱 연결
const serialManager = new SerialManager(
  (line) => {
    // 예: "GAS1=120, GAS2=450, GAS3=90"
    const gasMatch = line.match(/GAS1=(\d+),\s*GAS2=(\d+),\s*GAS3=(\d+)/);
    if (gasMatch) {
      sensorManager.updateAll(
        parseInt(gasMatch[1], 10),
        parseInt(gasMatch[2], 10),
        parseInt(gasMatch[3], 10)
      );
      updateUI();
      return;
    }

    if (line.includes('FIR1 WARNING')) sensorManager.triggerWarning('s1');
    if (line.includes('FIR2 WARNING')) sensorManager.triggerWarning('s2');
    if (line.includes('FIR3 WARNING')) sensorManager.triggerWarning('s3');
    if (line.includes('STATUS=NORMAL')) sensorManager.reset();
    updateUI();
  },
  (connected) => {
    badgeEl.textContent = connected ? '아두이노 연결됨' : '아두이노 미연결';
    badgeEl.className = `badge ${connected ? 'connected' : 'disconnected'}`;
  }
);

// 버튼 이벤트
document.getElementById('btn-location').addEventListener('click', () => {
  isSettingLocation = true;
  renderMap();
  alert('평면도 위의 파란 점 중 현재 내 위치로 지정할 교실이나 복도를 클릭하세요!');
});

canvas.addEventListener('click', (e) => {
  if (!isSettingLocation) return;
  const rect = canvas.getBoundingClientRect();
  const clickX = (e.clientX - rect.left) / rect.width;
  const clickY = (e.clientY - rect.top) / rect.height;

  let closestId = userNodeId;
  let minDist = Infinity;

  for (const [id, node] of Object.entries(nodes)) {
    const dist = Math.hypot(node.x - clickX, node.y - clickY);
    if (dist < minDist) {
      minDist = dist;
      closestId = id;
    }
  }

  userNodeId = closestId;
  isSettingLocation = false;
  updateUI();
});

// 발표용 시뮬레이션 (누를 때마다 4가지 시나리오 순환)
document.getElementById('btn-simulate').addEventListener('click', () => {
  const mode = simStep % 4;
  simStep++;

  if (mode === 0) {
    sensorManager.updateAll(520, 110, 95);  // 위험 구역 1 화재
  } else if (mode === 1) {
    sensorManager.updateAll(105, 580, 90);  // 위험 구역 2 화재
  } else if (mode === 2) {
    sensorManager.updateAll(110, 120, 610); // 복도 1 중앙 화재 (우회 경로 확인용)
  } else {
    sensorManager.updateAll(540, 560, 130); // 위험 구역 1 & 2 동시 화재
  }
  updateUI();
});

document.getElementById('btn-reset').addEventListener('click', () => {
  sensorManager.reset();
  updateUI();
});

document.getElementById('btn-serial').addEventListener('click', () => {
  serialManager.connect();
});

window.addEventListener('resize', renderMap);
window.addEventListener('load', updateUI);