/* 把信里用到的汉字笔画数据打包成 strokes-data.js（本地离线可用）
   用法：node build-strokes.js
   改完 letter-data.js 后重新跑一次即可 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const dataDir = path.join(root, 'vendor', 'hanzi-writer-data');

// 从 letter-data.js 里取出所有中文字符（复用同一份配置，避免手写两份）
global.window = {};
require(path.join(root, 'letter-data.js'));
const letter = global.window.LETTER;

const chars = new Set();
for (const line of letter.lines) {
  if (!line.text) continue;
  for (const ch of line.text) {
    if (/[\u3400-\u9fff]/.test(ch)) chars.add(ch);
  }
}

const bundle = {};
const missing = [];
for (const ch of chars) {
  const file = path.join(dataDir, ch + '.json');
  if (fs.existsSync(file)) {
    bundle[ch] = JSON.parse(fs.readFileSync(file, 'utf8'));
  } else {
    missing.push(ch);
  }
}

const out = '/* 本信用到的汉字笔画数据，由 build-strokes.js 生成 */\nwindow.STROKES = ' +
  JSON.stringify(bundle) + ';\n';
fs.writeFileSync(path.join(root, 'strokes-data.js'), out, 'utf8');

console.log('打包汉字数:', Object.keys(bundle).length);
console.log('生成文件:', path.join(root, 'strokes-data.js'));
console.log('大小:', (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1) + ' KB');
if (missing.length) console.log('缺少笔画数据的字符:', missing.join(' '));
