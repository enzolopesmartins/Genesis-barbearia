import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paraEscPos } from '../src/impressora.js';

test('imagem vira comandos da térmica, em faixas e com os pontos no lugar', () => {
  const width = 16;
  const height = 130;
  const data = new Uint8ClampedArray(width * height * 4).fill(255);
  const pintar = (x, y) => data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
  pintar(0, 0);
  pintar(15, 129);
  const b = paraEscPos({ data, width, height });
  assert.deepEqual(b.slice(0, 12), [0x1b, 0x40, 0x1d, 0x76, 0x30, 0, 2, 0, 128, 0, 0x80, 0]);
  assert.deepEqual(b.slice(10 + 256), [0x1d, 0x76, 0x30, 0, 2, 0, 2, 0, 0, 0, 0, 0x01, 0x1b, 0x64, 4]);
});
