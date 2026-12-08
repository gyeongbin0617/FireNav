class SerialManager {
  constructor(onParsedLine, onConnectionChange) {
    this.port = null;
    this.reader = null;
    this.onParsedLine = onParsedLine;
    this.onConnectionChange = onConnectionChange;
  }

  async connect() {
    if (!('serial' in navigator)) {
      alert('Chrome 또는 Edge 브라우저에서 실행해 주세요.');
      return;
    }

    try {
      this.port = await navigator.serial.requestPort();
      await this.port.open({ baudRate: 9600 });
      this.onConnectionChange(true);
      this.readLoop();
    } catch (err) {
      console.error('시리얼 연결 실패:', err);
      this.onConnectionChange(false);
    }
  }

  async readLoop() {
    const textDecoder = new TextDecoderStream();
    this.port.readable.pipeTo(textDecoder.writable);
    this.reader = textDecoder.readable.getReader();

    let buffer = '';
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split('\n');
        buffer = lines.pop();

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (line) this.onParsedLine(line);
        }
      }
    } catch (err) {
      console.error('데이터 수신 종료:', err);
      this.onConnectionChange(false);
    }
  }
}