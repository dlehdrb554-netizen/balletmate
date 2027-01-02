export function decodeBase64(input: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const output = new Uint8Array(Math.floor(input.length * 3 / 4));
  let buffer = 0, bits = 0, index = 0;
  for (const char of input) {
    if (char === "=") break;
    const value = alphabet.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) { bits -= 8; output[index++] = (buffer >> bits) & 255; }
  }
  return output.subarray(0, index);
}
