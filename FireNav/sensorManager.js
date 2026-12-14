class SensorManager {
  constructor(threshold = 400) {
    this.threshold = threshold;
    this.values = { s1: 0, s2: 0, s3: 0 };
    this.dangers = { s1: false, s2: false, s3: false };
  }

  updateAll(s1, s2, s3) {
    this.values.s1 = s1;
    this.values.s2 = s2;
    this.values.s3 = s3;

    this.dangers.s1 = s1 > this.threshold;
    this.dangers.s2 = s2 > this.threshold;
    this.dangers.s3 = s3 > this.threshold;
  }

  triggerWarning(key) {
    if (key in this.dangers) {
      this.dangers[key] = true;
      this.values[key] = Math.max(this.values[key], this.threshold + 50);
    }
  }

  reset() {
    this.values = { s1: 0, s2: 0, s3: 0 };
    this.dangers = { s1: false, s2: false, s3: false };
  }

  hasAnyFire() {
    return this.dangers.s1 || this.dangers.s2 || this.dangers.s3;
  }

  getBlockedNodes() {
    const blocked = new Set();
    if (this.dangers.s1) blocked.add('DANGER_1'); // 컴퓨터실 (위험 구역 1)
    if (this.dangers.s2) blocked.add('DANGER_2'); // 우측 하단 (위험 구역 2)
    if (this.dangers.s3) blocked.add('ROOM_B2');  // B2 교실
    return blocked;
  }
}