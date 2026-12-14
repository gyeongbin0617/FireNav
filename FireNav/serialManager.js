class SerialManager {
  constructor(onDataCallback, onStatusCallback) {
    this.onData = onDataCallback;
    this.onStatus = onStatusCallback;
    this.port = null;
    this.reader = null;
    this.keepReading = false;
  }

  async connect() {
    if (!('serial' in navigator)) {
      alert('이 브라우저는 Web Serial API를 지원하지 않습니다. Chrome이나 Edge를 사용해 주세요.');
      return;
    }

    try {
      this.port = await navigator.serial.requestPort();
      await this.port.open({ baudRate: 9600 });
      this.onStatus(true);
      this.keepReading = true;
      this.readLoop();
    } catch (err) {
      console.error('시리얼 연결 실패:', err);
      alert('연결 실패: 장치가 사용 중이거나 포트 선택이 취소되었습니다.');
      this.onStatus(false);
    }
  }

  async readLoop() {
    const textDecoder = new TextDecoderStream();
    const readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
    this.reader = textDecoder.readable.getReader();

    let buffer = '';

    try {
      while (this.keepReading) {
        const { value, done } = await this.reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop(); // 완전하지 않은 마지막 줄은 버퍼에 유지

          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed) this.onData(trimmed);
          }
        }
      }
    } catch (err) {
      console.error('데이터 읽기 오류:', err);
    } finally {
      this.reader.releaseLock();
      this.onStatus(false);
    }
  }

  async disconnect() {
    this.keepReading = false;
    if (this.reader) {
      await this.reader.cancel();
    }
    if (this.port) {
      await this.port.close();
    }
    this.onStatus(false);
  }
}