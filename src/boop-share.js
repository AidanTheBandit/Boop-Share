/**
 * BoopShare - A library for sending and receiving data via high-frequency audio
 */
class BoopShare {
  constructor(options = {}) {
    this.audioContext = null;
    this.options = {
      sampleRate: 44100,
      bitDuration: 0.1, // seconds per bit
      freq0: options.freq0 || 18000, // Hz for bit 0 (older devices)
      freq1: options.freq1 || 19000, // Hz for bit 1
      highFreq0: options.highFreq0 || 20000, // Hz for newer devices
      highFreq1: options.highFreq1 || 21000,
      redundancy: options.redundancy || 3, // number of times to send data
      useHighFreq: options.useHighFreq || false,
      preamble: [1, 0, 1, 0, 1, 0], // sync sequence
      ...options
    };
  }

  async init() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
    }
  }

  // Encode data to binary array
  encodeData(data) {
    let binary = [];
    if (typeof data === 'string') {
      for (let i = 0; i < data.length; i++) {
        let charCode = data.charCodeAt(i);
        for (let j = 7; j >= 0; j--) {
          binary.push((charCode >> j) & 1);
        }
      }
    } else if (data instanceof Uint8Array) {
      for (let byte of data) {
        for (let j = 7; j >= 0; j--) {
          binary.push((byte >> j) & 1);
        }
      }
    }
    // Add simple checksum (parity)
    let checksum = binary.reduce((a, b) => a ^ b, 0);
    binary.push(checksum);
    return binary;
  }

  // Decode binary array to data
  decodeData(binary) {
    if (binary.length % 8 !== 1) return null; // invalid length
    let dataBits = binary.slice(0, -1);
    let checksum = binary[binary.length - 1];
    let computedChecksum = dataBits.reduce((a, b) => a ^ b, 0);
    if (checksum !== computedChecksum) return null; // checksum error
    let bytes = [];
    for (let i = 0; i < dataBits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) {
        byte |= dataBits[i + j] << (7 - j);
      }
      bytes.push(byte);
    }
    return new Uint8Array(bytes);
  }

  // Generate audio buffer for a bit
  generateTone(bit, duration) {
    const freq = bit ? (this.options.useHighFreq ? this.options.highFreq1 : this.options.freq1) :
                       (this.options.useHighFreq ? this.options.highFreq0 : this.options.freq0);
    const sampleRate = this.audioContext.sampleRate;
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = this.audioContext.createBuffer(1, numSamples, sampleRate);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < numSamples; i++) {
      channelData[i] = Math.sin(2 * Math.PI * freq * i / sampleRate);
    }
    return buffer;
  }

  // Send data
  async send(data) {
    await this.init();
    const binary = this.encodeData(data);
    const fullData = [...this.options.preamble, ...binary];
    const source = this.audioContext.createBufferSource();
    const buffers = [];
    for (let bit of fullData) {
      buffers.push(this.generateTone(bit, this.options.bitDuration));
    }
    // Concatenate buffers
    const totalSamples = buffers.reduce((sum, buf) => sum + buf.length, 0);
    const outputBuffer = this.audioContext.createBuffer(1, totalSamples, this.audioContext.sampleRate);
    const outputData = outputBuffer.getChannelData(0);
    let offset = 0;
    for (let buf of buffers) {
      outputData.set(buf.getChannelData(0), offset);
      offset += buf.length;
    }
    source.buffer = outputBuffer;
    source.connect(this.audioContext.destination);
    // Send multiple times for redundancy
    for (let i = 0; i < this.options.redundancy; i++) {
      source.start();
      await new Promise(resolve => setTimeout(resolve, outputBuffer.duration * 1000 + 100));
    }
  }

  // Receive data
  async receive(callback) {
    await this.init();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = this.audioContext.createMediaStreamSource(stream);
      const analyser = this.audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      let receivedBits = [];
      let preambleDetected = false;
      let preambleIndex = 0;
      const freq0 = this.options.useHighFreq ? this.options.highFreq0 : this.options.freq0;
      const freq1 = this.options.useHighFreq ? this.options.highFreq1 : this.options.freq1;
      const bin0 = Math.round(freq0 * analyser.fftSize / this.audioContext.sampleRate);
      const bin1 = Math.round(freq1 * analyser.fftSize / this.audioContext.sampleRate);
      const checkInterval = setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        const power0 = dataArray[bin0];
        const power1 = dataArray[bin1];
        const bit = power1 > power0 ? 1 : 0;
        if (!preambleDetected) {
          if (bit === this.options.preamble[preambleIndex]) {
            preambleIndex++;
            if (preambleIndex === this.options.preamble.length) {
              preambleDetected = true;
            }
          } else {
            preambleIndex = 0;
          }
        } else {
          receivedBits.push(bit);
          // Check if we have enough bits (assuming known length or end marker)
          // For simplicity, assume fixed length or detect end
          // Here, we'll collect until we have a valid decode
          if (receivedBits.length >= 8) { // at least 1 byte + checksum
            const decoded = this.decodeData(receivedBits);
            if (decoded) {
              callback(decoded);
              clearInterval(checkInterval);
              stream.getTracks().forEach(track => track.stop());
            }
          }
        }
      }, this.options.bitDuration * 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
    }
  }
}

export default BoopShare;