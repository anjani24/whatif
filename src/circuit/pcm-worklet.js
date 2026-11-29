// Resample the microphone to the gateway's 16 kHz mono, signed PCM format.
class BenchPcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.buffer = new ArrayBuffer(1280);
    this.offset = 0;
    this.capturing = true;
    this.port.onmessage = (event) => {
      if (event.data !== 'finish' || !this.capturing) return;
      this.capturing = false;
      this.flush();
      this.port.postMessage('finished');
    };
  }

  flush() {
    if (!this.offset) return;
    const packet = this.offset === 1280 ? this.buffer : this.buffer.slice(0, this.offset);
    this.port.postMessage(packet, [packet]);
    this.buffer = new ArrayBuffer(1280);
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!this.capturing || !channel) return true;
    let output = new DataView(this.buffer);
    for (const sample of channel) {
      this.sum += sample;
      this.count += 1;
      this.phase += 16000;
      if (this.phase < sampleRate) continue;
      this.phase -= sampleRate;
      const normalized = Math.max(-1, Math.min(1, this.sum / this.count));
      output.setInt16(this.offset, Math.round(normalized * (normalized < 0 ? 32768 : 32767)), true);
      this.offset += 2;
      this.sum = 0;
      this.count = 0;
      if (this.offset === 1280) {
        this.flush();
        output = new DataView(this.buffer);
      }
    }
    return true;
  }
}

registerProcessor('bench-pcm', BenchPcmProcessor);
