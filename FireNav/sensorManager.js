class SensorManager {
  constructor(threshold = 400) {
    this.threshold = threshold; // 아두이노 코드와 동일한 임계값 400
    this.values = { s1: 0, s2: 0, s3: 0 };
    this.dangers = { s1: false, s2: false, s3: false };
  }

  // 아두이노 "GAS1=..., GAS2=..., GAS3=..." 데이터 업데이트
  updateAll(s1, s2, s3) {
    this.values = { s1, s2, s3 };
    this.dangers.s1 = s1 > this.threshold;
    this.dangers.s2 = s2 > this.threshold;
    this.dangers.s3 = s3 > this.threshold;
  }

  // 개별 경고 문자열("FIR1 WARNING" 등) 수신 시 강제 경보 처리
  triggerWarning(sensorKey) {
    this.dangers[sensorKey] = true;
    if (this.values[sensorKey] <= this.threshold) {
      this.values[sensorKey] = 450;
    }
  }

  // 현재 화재가 발생한 평면도 노드 목록 반환
  getBlockedNodes() {
    const blocked = new Set();
    if (this.dangers.s1) blocked.add('DANGER_1'); // 컴퓨터실 (위험 구역 1)
    if (this.dangers.s2) blocked.add('DANGER_2'); // 우측 하단 (위험 구역 2)
    if (this.dangers.s3) blocked.add('ROOM_B2');  // B2 교실 (변경됨)
    return blocked;
  }

  hasAnyFire() {
    return this.dangers.s1 || this.dangers.s2 || this.dangers.s3;
  }

  reset() {
    this.values = { s1: 0, s2: 0, s3: 0 };
    this.dangers = { s1: false, s2: false, s3: false };
  }
}