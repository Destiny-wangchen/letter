/* 把读信录音压小（手机流量/弱网下才放得连贯）
   用法：node tools/compress-voice.js <输入.mp3> <输出.mp3> [kbps]
   默认 64kbps 单声道；解码用 mpg123-decoder，编码用 lamejs，都是纯 JS，不依赖 ffmpeg */
const fs = require('fs');
const { MPEGDecoder } = require('mpg123-decoder');

// lamejs 的 Lame.js 直接引用全局名字，Node 下要先补上
global.MPEGMode = require('lamejs/src/js/MPEGMode');
global.BitStream = require('lamejs/src/js/BitStream');
global.Lame = require('lamejs/src/js/Lame');
const lamejs = require('lamejs');

const input = process.argv[2];
const output = process.argv[3];
const kbps = +(process.argv[4] || 64);
if (!input || !output) { console.error('usage: node tools/compress-voice.js in.mp3 out.mp3 [kbps]'); process.exit(1); }

(async () => {
  const decoder = new MPEGDecoder();
  await decoder.ready;
  console.log('解码中…');
  const decoded = decoder.decode(new Uint8Array(fs.readFileSync(input)));
  const sr = decoded.sampleRate;
  const chans = decoded.channelData;
  const n = decoded.samplesDecoded;
  console.log('时长', (n / sr).toFixed(1) + 's', '声道', chans.length, '采样率', sr);

  // 下混成单声道 int16
  const pcm = new Int16Array(n);
  const L = chans[0];
  const R = chans[1] || chans[0];
  for (let i = 0; i < n; i++) {
    const v = (L[i] + R[i]) * 0.5;
    pcm[i] = v > 1 ? 32767 : v < -1 ? -32768 : (v * 32767) | 0;
  }
  decoder.free();

  console.log('编码中…', kbps + 'kbps');
  const encoder = new lamejs.Mp3Encoder(1, sr, kbps);
  const chunks = [];
  const BLOCK = 1152 * 8;
  for (let i = 0; i < n; i += BLOCK) {
    const block = pcm.subarray(i, Math.min(i + BLOCK, n));
    const buf = encoder.encodeBuffer(block);
    if (buf.length) chunks.push(Buffer.from(buf));
  }
  const tail = encoder.flush();
  if (tail.length) chunks.push(Buffer.from(tail));

  const out = Buffer.concat(chunks);
  fs.writeFileSync(output, out);
  console.log('写出', output, (out.length / 1024 / 1024).toFixed(2) + 'MB');
})().catch(e => { console.error('失败', e); process.exit(1); });
