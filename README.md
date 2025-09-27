# Boop-Share

A JavaScript library for sending and receiving data using high-frequency audio tones, similar to dial-up modems. It supports redundancy for reliable transmission and is designed to work on both older and newer devices by allowing configurable frequency ranges.

## Features

- High-frequency audio data transmission (ultrasonic for newer devices, high audible for older)
- Redundant transmission to improve reliability
- Simple API for sending and receiving data
- Browser-compatible using Web Audio API
- Configurable frequencies and parameters

## Installation

```bash
npm install boop-share
```

## Usage

### Basic Example

```javascript
import BoopShare from 'boop-share';

// Create instance
const boopShare = new BoopShare();

// Send data
await boopShare.send('Hello, World!');

// Receive data
boopShare.receive((data) => {
  console.log('Received:', new TextDecoder().decode(data));
});
```

### Advanced Configuration

```javascript
const boopShare = new BoopShare({
  useHighFreq: true, // Use ultrasonic frequencies for newer devices
  redundancy: 5,     // Send data 5 times for better reliability
  bitDuration: 0.05  // Faster transmission (50ms per bit)
});

await boopShare.send(new Uint8Array([72, 101, 108, 108, 111])); // "Hello"
```

## API

### Constructor Options

- `freq0`: Frequency for bit 0 (default: 18000 Hz)
- `freq1`: Frequency for bit 1 (default: 19000 Hz)
- `highFreq0`: High frequency for bit 0 (default: 20000 Hz)
- `highFreq1`: High frequency for bit 1 (default: 21000 Hz)
- `useHighFreq`: Use high frequencies if true (default: false)
- `redundancy`: Number of times to send data (default: 3)
- `bitDuration`: Duration per bit in seconds (default: 0.1)
- `preamble`: Sync sequence array (default: [1,0,1,0,1,0])

### Methods

- `send(data)`: Send string or Uint8Array data
- `receive(callback)`: Receive data, callback receives Uint8Array

## How It Works

Boop-Share uses Frequency Shift Keying (FSK) to encode binary data into audio tones. Each bit is represented by a different frequency, and data is transmitted with a preamble for synchronization. Redundancy is achieved by sending the data multiple times, allowing the receiver to use error correction.

For older devices, it uses frequencies around 18-19kHz. For newer devices with better audio hardware, it can use ultrasonic frequencies above 20kHz.

## Browser Support

Requires Web Audio API and getUserMedia for microphone access. Works in modern browsers that support these APIs.

## License

MIT
