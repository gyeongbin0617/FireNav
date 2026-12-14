const sensorManager = new SensorManager(400);

const canvas = document.getElementById('map-canvas');
const ctx = canvas.getContext('2d');
const statusBanner = document.getElementById('status-banner');
const targetExitEl = document.getElementById('target-exit');
const badgeEl = document.getElementById('connection-badge');

// 안내견(가이드 강아지) 이미지 로드 및 애니메이션 변수
const dogImg = new Image();
dogImg.src = 'assets/guide_dog.png';

let dogAnimFrame = null;
let dogProgress = 0; // 0.0 ~ 1.0 (대피 경로 상 진행도)
let activeSafePath = [];
let simActive = false; // 시뮬레이션 중일 때 실시간 정상 패킷 덮어쓰기 방지

// fire_1_floor_3.png 기준 비율 좌표 (CORRIDOR_R은 위치 선택 제외, POS_3 중앙 정렬)
const nodes = {
  EXIT_1:     { x: 0.068, y: 0.125, label: '출구 1 (EXIT 1)', isExit: true },
  EXIT_2:     { x: 0.942, y: 0.125, label: '출구 2 (EXIT 2)', isExit: true },

  // 복도 1 직선 통로 및 각 교실 문 앞 지점 (y = 0.405 고정)
  JUNCTION_1: { x: 0.073, y: 0.405, label: '위치 1' },
  DOOR_B1:    { x: 0.095, y: 0.405, label: 'B1 문 앞', selectable: false },
  DOOR_A1:    { x: 0.228, y: 0.405, label: 'A1 문 앞', selectable: false },
  DOOR_B2:    { x: 0.265, y: 0.405, label: 'B2 문 앞', selectable: false },
  DOOR_A2:    { x: 0.402, y: 0.405, label: 'A2 문 앞', selectable: false },
  DOOR_LIB:   { x: 0.425, y: 0.405, label: '도서실 문 앞', selectable: false },
  CORRIDOR_C: { x: 0.552, y: 0.405, label: '복도 1(중앙)', selectable: false },
  DOOR_MUSIC: { x: 0.678, y: 0.405, label: '음악실 문 앞', selectable: false },
  CORRIDOR_R: { x: 0.773, y: 0.405, label: '복도 1(동)', selectable: false },
  JUNCTION_2: { x: 0.934, y: 0.405, label: '위치 2' },

  // 하단 중앙 통로 끝 '위치 3'
  POS_3:      { x: 0.552, y: 0.805, label: '위치 3' },

  // 교실 및 위험 구역 (각 문 앞 x좌표와 수직 정렬)
  ROOM_A1:    { x: 0.228, y: 0.215, label: 'A1 교실', isRoom: true },
  ROOM_A2:    { x: 0.402, y: 0.215, label: 'A2 교실', isRoom: true },
  DANGER_1:   { x: 0.580, y: 0.215, label: '위험 구역 1 (컴퓨터실)', isRoom: true },
  ROOM_SCI:   { x: 0.773, y: 0.215, label: '과학실', isRoom: true },
  ROOM_B1:    { x: 0.095, y: 0.610, label: 'B1 교실', isRoom: true },
  ROOM_B2:    { x: 0.265, y: 0.610, label: 'B2 교실', isRoom: true },
  ROOM_LIB:   { x: 0.425, y: 0.610, label: '도서실', isRoom: true },
  ROOM_MUSIC: { x: 0.678, y: 0.610, label: '음악실', isRoom: true },
  DANGER_2:   { x: 0.870, y: 0.610, label: '위험 구역 2 (보건실)', isRoom: true },
};

// 평면도 통로 연결 그래프 (POS_3는 중앙 세로 통로로 CORRIDOR_C와 수직 연결)
const edges = {
  EXIT_1:     ['JUNCTION_1'],
  EXIT_2:     ['JUNCTION_2'],

  JUNCTION_1: ['EXIT_1', 'DOOR_B1'],
  DOOR_B1:    ['JUNCTION_1', 'ROOM_B1', 'DOOR_A1'],
  DOOR_A1:    ['DOOR_B1', 'ROOM_A1', 'DOOR_B2'],
  DOOR_B2:    ['DOOR_A1', 'ROOM_B2', 'DOOR_A2'],
  DOOR_A2:    ['DOOR_B2', 'ROOM_A2', 'DOOR_LIB'],
  DOOR_LIB:   ['DOOR_A2', 'ROOM_LIB', 'CORRIDOR_C'],
  CORRIDOR_C: ['DOOR_LIB', 'DANGER_1', 'POS_3', 'DOOR_MUSIC'],
  DOOR_MUSIC: ['CORRIDOR_C', 'ROOM_MUSIC', 'CORRIDOR_R'],
  CORRIDOR_R: ['DOOR_MUSIC', 'ROOM_SCI', 'DANGER_2', 'JUNCTION_2'],
  JUNCTION_2: ['CORRIDOR_R', 'EXIT_2'],

  POS_3:      ['CORRIDOR_C'],

  ROOM_A1:    ['DOOR_A1'],
  ROOM_A2:    ['DOOR_A2'],
  DANGER_1:   ['CORRIDOR_C'],
  ROOM_SCI:   ['CORRIDOR_R'],
  ROOM_B1:    ['DOOR_B1'],
  ROOM_B2:    ['DOOR_B2'],
  ROOM_LIB:   ['DOOR_LIB'],
  ROOM_MUSIC: ['DOOR_MUSIC'],
  DANGER_2:   ['CORRIDOR_R'],
};

// 화재 구역 바로 앞 복도 구간만 차단 (다른 교실 벽 통과 없이 반대쪽 출구로 우회)
const dangerCorridorMap = {
  DANGER_1: ['CORRIDOR_C'],
  DANGER_2: ['CORRIDOR_R'],
  ROOM_B2:  [],
};

let userNodeId = 'POS_3'; // 기본 내 위치 (위치 3)
let isSettingLocation = false;
let simStep = 0;

function isSelectableNode(node) {
  return node.selectable !== false;
}

function getEffectiveBlockedSet() {
  const blocked = new Set(sensorManager.getBlockedNodes());
  for (const id of [...blocked]) {
    for (const corridorId of dangerCorridorMap[id] || []) {
      if (corridorId !== userNodeId) {
        blocked.add(corridorId);
      }
    }
  }
  return blocked;
}

// 화재 구역(blockedSet)과 다른 교실 내부를 제외하고 가장 가까운 출구까지 BFS 탐색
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
      if (visited.has(next) || blockedSet.has(next)) continue;
      if (nodes[next].isRoom && next !== startId) continue;
      visited.add(next);
      queue.push([...path, next]);
    }
  }
  return null;
}

// 대피 경로 상에서 강아지가 움직이도록 위치 계산 및 그리기
function drawGuideDog(path, progress) {
  if (!path || path.length < 2 || !dogImg.complete || dogImg.naturalWidth === 0) return;

  const segments = [];
  let totalLen = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const a = nodes[path[i]];
    const b = nodes[path[i + 1]];
    const ax = a.x * canvas.width;
    const ay = a.y * canvas.height;
    const bx = b.x * canvas.width;
    const by = b.y * canvas.height;
    const len = Math.hypot(bx - ax, by - ay);
    segments.push({ ax, ay, bx, by, len });
    totalLen += len;
  }
  if (totalLen === 0) return;

  let targetDist = progress * totalLen;
  let seg = segments[segments.length - 1];
  let localT = 1;

  for (const s of segments) {
    if (targetDist <= s.len) {
      seg = s;
      localT = s.len > 0 ? targetDist / s.len : 0;
      break;
    }
    targetDist -= s.len;
  }

  const x = seg.ax + (seg.bx - seg.ax) * localT;
  const bounce = Math.abs(Math.sin(progress * Math.PI * 12)) * 6;
  const y = seg.ay + (seg.by - seg.ay) * localT - bounce;
  const facingLeft = seg.bx < seg.ax;
  const radius = 18;

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#16a34a';
  ctx.stroke();
  ctx.clip();

  if (facingLeft) ctx.scale(-1, 1);
  ctx.drawImage(dogImg, -radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

function startDogAnimation() {
  if (dogAnimFrame) return;
  const step = () => {
    if (!sensorManager.hasAnyFire() || activeSafePath.length < 2) {
      dogAnimFrame = null;
      return;
    }
    dogProgress = (dogProgress + 0.0035) % 1;
    renderMap();
    dogAnimFrame = requestAnimationFrame(step);
  };
  dogAnimFrame = requestAnimationFrame(step);
}

function renderMap() {
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.round(rect.width);
  const targetH = Math.round(rect.height);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const blockedSet = getEffectiveBlockedSet();

  // 1) 화재 발생 시 최적 안전 대피 경로 표시 및 강아지 애니메이션
  if (sensorManager.hasAnyFire()) {
    const safePath = findSafePath(userNodeId, blockedSet);
    activeSafePath = safePath || [];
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

      drawGuideDog(safePath, dogProgress);
      startDogAnimation();

      const exitNode = nodes[safePath[safePath.length - 1]];
      targetExitEl.textContent = `${exitNode.label} 방향 대피`;
    } else {
      targetExitEl.textContent = '⚠️ 인접 통로 차단 - 제자리 대기/구조 요청';
    }
  } else {
    activeSafePath = [];
    dogProgress = 0;
    targetExitEl.textContent = '대기 중 (정상)';
  }

  // 2) 선택 가능한 위치 포인트만 표시 (CORRIDOR_R 등 내부 경유지 제외, POS_3 포함)
  for (const [, node] of Object.entries(nodes)) {
    if (!isSelectableNode(node)) continue;
    const px = node.x * canvas.width;
    const py = node.y * canvas.height;

    ctx.beginPath();
    ctx.arc(px, py, isSettingLocation ? 7 : 4, 0, Math.PI * 2);
    ctx.fillStyle = isSettingLocation ? 'rgba(14, 165, 233, 0.8)' : 'rgba(100, 116, 139, 0.35)';
    ctx.fill();
  }

  // 3) 실제 감지된 위험 구역에만 화재 아이콘 표시
  for (const blockedId of sensorManager.getBlockedNodes()) {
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
    if (sensorManager.dangers.s2) activeNames.push('위험 구역 2(보건실)');
    if (sensorManager.dangers.s3) activeNames.push('B2 교실');

    statusBanner.className = 'status-banner danger';
    statusBanner.textContent = `🚨 화재 경고! [${activeNames.join(', ')}] 감지 — 녹색 경로로 대피하세요!`;
  } else {
    statusBanner.className = 'status-banner safe';
    statusBanner.textContent = '✅ 현재 건물 내 화재 징후가 없습니다. (STATUS=NORMAL)';
  }

  renderMap();
}

// HC-05 블루투스 / 시리얼 데이터 파싱 연결
const serialManager = new SerialManager(
  (line) => {
    if (simActive) return;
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

    if (line.includes('FIR1')) sensorManager.triggerWarning('s1');
    if (line.includes('FIR2')) sensorManager.triggerWarning('s2');
    if (line.includes('FIR3')) sensorManager.triggerWarning('s3');
    if (line.includes('STATUS=NORMAL')) sensorManager.reset();
    updateUI();
  },
  (connected) => {
    badgeEl.textContent = connected ? 'HC-05 연결됨' : 'HC-05 미연결';
    badgeEl.className = `badge ${connected ? 'connected' : 'disconnected'}`;
  }
);

// 버튼 이벤트
document.getElementById('btn-location').addEventListener('click', () => {
  isSettingLocation = true;
  renderMap();
  alert('평면도 위의 파란 점 중 현재 내 위치로 지정할 교실이나 위치를 클릭하세요!');
});

canvas.addEventListener('click', (e) => {
  if (!isSettingLocation) return;
  const rect = canvas.getBoundingClientRect();
  const clickX = (e.clientX - rect.left) / rect.width;
  const clickY = (e.clientY - rect.top) / rect.height;

  let closestId = userNodeId;
  let minDist = Infinity;

  for (const [id, node] of Object.entries(nodes)) {
    if (!isSelectableNode(node)) continue;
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
  simActive = true;
  const mode = simStep % 4;
  simStep++;

  if (mode === 0) {
    sensorManager.updateAll(520, 110, 95);  // 위험 구역 1 화재
  } else if (mode === 1) {
    sensorManager.updateAll(105, 580, 90);  // 위험 구역 2(보건실) 화재
  } else if (mode === 2) {
    sensorManager.updateAll(110, 120, 610); // B2 교실 화재
  } else {
    sensorManager.updateAll(540, 560, 130); // 위험 구역 1 & 2 동시 화재
  }
  updateUI();
});

document.getElementById('btn-reset').addEventListener('click', () => {
  simActive = false;
  sensorManager.reset();
  updateUI();
});

document.getElementById('btn-serial').addEventListener('click', () => {
  serialManager.connect();
});

window.addEventListener('resize', renderMap);
window.addEventListener('load', updateUI);