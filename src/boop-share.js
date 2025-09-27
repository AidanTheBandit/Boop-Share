/**
 * BoopShare - A library for sending and receiving data via high-frequency audio
 */
class BoopShare {
  constructor(options = {}) {
    this.audioContext = null;
    this.receiveInterval = null;
    this.stream = null;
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
      deviceId: options.deviceId || 0, // unique device identifier (0-255)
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
    // Add device ID (1 byte)
    let deviceId = this.options.deviceId;
    for (let j = 7; j >= 0; j--) {
      binary.push((deviceId >> j) & 1);
    }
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
    if (binary.length < 9) return null; // at least deviceId + 1 data byte + checksum
    let deviceIdBits = binary.slice(0, 8);
    let dataBits = binary.slice(8, -1);
    let checksum = binary[binary.length - 1];
    let allBits = [...deviceIdBits, ...dataBits];
    let computedChecksum = allBits.reduce((a, b) => a ^ b, 0);
    if (checksum !== computedChecksum) return null; // checksum error
    // Extract deviceId
    let deviceId = 0;
    for (let j = 0; j < 8; j++) {
      deviceId |= deviceIdBits[j] << (7 - j);
    }
    // Extract data
    let bytes = [];
    for (let i = 0; i < dataBits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) {
        byte |= dataBits[i + j] << (7 - j);
      }
      bytes.push(byte);
    }
    return { deviceId, data: new Uint8Array(bytes) };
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

  // Receive data continuously
  async startReceiving(callback) {
    if (this.receiveInterval) return; // already receiving
    await this.init();
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = this.audioContext.createMediaStreamSource(this.stream);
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
      this.receiveInterval = setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        const power0 = dataArray[bin0];
        const power1 = dataArray[bin1];
        const bit = power1 > power0 ? 1 : 0;
        if (!preambleDetected) {
          if (bit === this.options.preamble[preambleIndex]) {
            preambleIndex++;
            if (preambleIndex === this.options.preamble.length) {
              preambleDetected = true;
              receivedBits = [];
            }
          } else {
            preambleIndex = 0;
          }
        } else {
          receivedBits.push(bit);
          // Check for complete message
          if (receivedBits.length >= 17) { // deviceId (8) + at least 1 data byte (8) + checksum (1)
            const decoded = this.decodeData(receivedBits);
            if (decoded && decoded.deviceId !== this.options.deviceId) {
              callback(decoded.data, decoded.deviceId);
            }
            // Reset for next message
            preambleDetected = false;
            preambleIndex = 0;
            receivedBits = [];
          }
        }
      }, this.options.bitDuration * 1000);
    } catch (err) {
      console.error('Error accessing microphone:', err);
    }
  }

  // Stop receiving
  stopReceiving() {
    if (this.receiveInterval) {
      clearInterval(this.receiveInterval);
      this.receiveInterval = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  }

  // Legacy receive method for backward compatibility
  async receive(callback) {
    await this.startReceiving((data, deviceId) => callback(data));
    // For backward compatibility, stop after first message
    setTimeout(() => this.stopReceiving(), 10000); // stop after 10 seconds if no message
  }
}

export default BoopShare;