describe('BoopShare', () => {
  let BoopShare;

  beforeAll(async () => {
    const module = await import('../src/boop-share.js');
    BoopShare = module.default;
  });

  test('encode and decode data', () => {
    const boopShare = new BoopShare();
    const data = 'Hi';
    const encoded = boopShare.encodeData(data);
    const decoded = boopShare.decodeData(encoded);
    expect(decoded).toEqual(new Uint8Array([72, 105])); // 'H' = 72, 'i' = 105
  });

  test('encode and decode with checksum', () => {
    const boopShare = new BoopShare();
    const data = new Uint8Array([1, 2, 3]);
    const encoded = boopShare.encodeData(data);
    const decoded = boopShare.decodeData(encoded);
    expect(decoded).toEqual(data);
  });

  test('invalid checksum', () => {
    const boopShare = new BoopShare();
    const encoded = [0, 0, 0, 0, 0, 0, 0, 0, 1]; // 8 zeros + wrong checksum
    const decoded = boopShare.decodeData(encoded);
    expect(decoded).toBeNull();
  });
});