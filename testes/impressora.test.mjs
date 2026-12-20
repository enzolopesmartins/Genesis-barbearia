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
  // 2ª faixa: as 2 linhas que faltam da imagem (a última com o último ponto), 10 mm em branco e o avanço
  const fim = b.slice(266);
  assert.deepEqual(fim.slice(0, 12), [0x1d, 0x76, 0x30, 0, 2, 0, 82, 0, 0, 0, 0, 0x01]);
  assert.equal(fim.length, 8 + 82 * 2 + 3);
  assert.deepEqual(fim.slice(12, -3).filter(Boolean), []);
  assert.deepEqual(fim.slice(-3), [0x1b, 0x64, 4]);
});
