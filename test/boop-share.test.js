describe('BoopShare', () => {
  let BoopShare;

  beforeAll(async () => {
    const module = await import('../src/boop-share.js');
    BoopShare = module.default;
  });

  test('encode and decode data', () => {
    const boopShare = new BoopShare({ deviceId: 1 });
    const data = 'Hi';
    const encoded = boopShare.encodeData(data);
    const decoded = boopShare.decodeData(encoded);
    expect(decoded.deviceId).toBe(1);
    expect(decoded.data).toEqual(new Uint8Array([72, 105])); // 'H' = 72, 'i' = 105
  });

  test('encode and decode with checksum', () => {
    const boopShare = new BoopShare({ deviceId: 2 });
    const data = new Uint8Array([1, 2, 3]);
    const encoded = boopShare.encodeData(data);
    const decoded = boopShare.decodeData(encoded);
    expect(decoded.deviceId).toBe(2);
    expect(decoded.data).toEqual(data);
  });

  test('invalid checksum', () => {
    const boopShare = new BoopShare();
    const encoded = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]; // invalid
    const decoded = boopShare.decodeData(encoded);
    expect(decoded).toBeNull();
  });

  test('exclude own data', () => {
    const boopShare = new BoopShare({ deviceId: 5 });
    const data = 'test';
    const encoded = boopShare.encodeData(data);
    const decoded = boopShare.decodeData(encoded);
    expect(decoded.deviceId).toBe(5);
    // In real-time receive, this would be filtered out
  });
});