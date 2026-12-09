/* 逐笔书写引擎：信封展开 → 信纸现身 → 逐行逐字书写 → 停住 */
(function () {
  'use strict';

  var cfg = window.LETTER;
  var STROKES = window.STROKES || {};
  var $ = function (id) { return document.getElementById(id); };

  var envelope = $('envelope');
  var letter = $('letter');
  var linesBox = $('lines');
  var signBox = $('sign');
  var hint = $('hint');
  var skipBtn = $('skipBtn');
  var endControls = $('endControls');
  var footer = $('footer');

  var skipped = false;          // 用户点了「直接看信」
  var runId = 0;                // 重看时用于中断上一轮
  document.documentElement.style.setProperty('--ink', cfg.ink || '#22252b');
  $('envTo').textContent = '给 ' + (cfg.to || '你');

  function wait(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function isHan(ch) { return /[\u3400-\u9fff]/.test(ch); }

  /* 写一个汉字到已入 DOM 的 box：本地笔画数据逐笔动画 */
  function writeHanInto(box, ch, myRun) {
    return new Promise(function (resolve) {
      var done = false;
      function finish() { if (done) return; done = true; resolve(); }
      if (skipped || myRun !== runId || !STROKES[ch]) {
        box.textContent = ch;
        box.classList.add('static-char');
        finish();
        return;
      }
      try {
        var writer = HanziWriter.create(box, ch, {
          charDataLoader: function (c, onLoad) {
            if (STROKES[c]) onLoad(STROKES[c]);
          },
          width: 30, height: 30, padding: 1,
          showOutline: false, showCharacter: true,
          strokeColor: cfg.ink || '#22252b',
          strokeWidth: 2.2,
          strokeAnimationSpeed: Math.max(0.5, (cfg.speed || 5) * 1.6),
          delayBetweenStrokes: Math.max(8, 120 / (cfg.speed || 5)),
          strokeFadeDuration: 90
        });
        writer.animateCharacter({ onComplete: finish });
        // 兜底：万一 onComplete 不触发，按笔画数估算一个上限时间
        var strokes = (STROKES[ch].strokes || []).length;
        var est = strokes * (500 / Math.max(1, (cfg.speed || 5) * 1.6)) + 2000;
        setTimeout(finish, est);
      } catch (e) {
        box.textContent = ch;
        box.classList.add('static-char');
        finish();
      }
    });
  }

  /* 写非汉字（标点/空格）到已入 DOM 的 box：淡入 */
  function writeDotInto(box, myRun) {
    return new Promise(function (resolve) {
      if (skipped || myRun !== runId) { box.classList.add('show'); resolve(); return; }
      requestAnimationFrame(function () { box.classList.add('show'); });
      setTimeout(resolve, 100);
    });
  }

  /* 英文行：手写体逐字显现 */
  function writeEnglishLine(box, text, myRun) {
    return new Promise(function (resolve) {
      box.classList.add('en');
      if (skipped || myRun !== runId) {
        box.textContent = text;
        resolve(); return;
      }
      var chars = text.split('');
      var spans = chars.map(function (c) {
        var s = document.createElement('span');
        s.className = 'en-char';
        s.textContent = c === ' ' ? '\u00a0' : c;
        box.appendChild(s);
        return s;
      });
      var i = 0;
      var gap = Math.max(40, 130 / (cfg.speed || 5));
      (function step() {
        if (skipped || myRun !== runId) {
          spans.forEach(function (s) { s.classList.add('show'); });
          resolve(); return;
        }
        if (i >= spans.length) { resolve(); return; }
        spans[i].classList.add('show');
        i++;
        setTimeout(step, gap);
      })();
    });
  }

  /* 写一行中文：行先入 DOM，再逐字写入 */
  function buildLine(text, myRun, container) {
    var line = document.createElement('span');
    line.className = 'line';
    container.appendChild(line);
    var chars = Array.from(text);
    // 按可用宽度和字数自适应字号，保证整行不溢出
    var avail = (container.clientWidth || $('paper').clientWidth || 316) - 4;
    var n = Math.max(chars.length, 1);
    var cell = Math.max(17, Math.min(30, Math.floor(avail / n)));
    // 字号到下限仍放不下时，用轻微负字距收紧，避免裁切
    var need = n * cell;
    var spacing = need > avail ? -Math.min(2, (need - avail) / n) : 0;
    line.style.setProperty('--cell', cell + 'px');
    line.style.letterSpacing = spacing.toFixed(1) + 'px';
    var chain = Promise.resolve();
    chars.forEach(function (ch) {
      chain = chain.then(function () {
        // 先创建字节点并插入 DOM，再开始动画
        var node = document.createElement('span');
        if (isHan(ch)) {
          node.className = 'hz';
          line.appendChild(node);
          return writeHanInto(node, ch, myRun);
        } else {
          node.className = 'dot';
          node.textContent = ch;
          line.appendChild(node);
          return writeDotInto(node, myRun);
        }
      }).then(function () {
        var paper = $('paper');
        paper.scrollTop = paper.scrollHeight;
        if (!skipped && myRun === runId) return wait(cfg.charGap || 120);
      });
    });
    return chain;
  }

  function clearAll() {
    linesBox.innerHTML = '';
    signBox.innerHTML = '';
    footer.classList.remove('show');
  }

  /* 主流程 */
  async function play() {
    var myRun = ++runId;
    skipped = false;
    clearAll();

    // 复位信封与信纸
    envelope.classList.remove('opened', 'away');
    letter.classList.remove('out');
    hint.classList.remove('show');
    skipBtn.hidden = false;
    endControls.hidden = true;

    await wait(400);
    if (myRun !== runId) return;

    hint.classList.add('show');
    await wait(900);
    if (myRun !== runId) return;

    // 1. 信封打开
    envelope.classList.add('opened');
    await wait(700);
    if (myRun !== runId) return;

    // 2. 信纸抽出并展开
    letter.classList.add('out');
    envelope.classList.add('away');
    await wait(1100);
    if (myRun !== runId) return;
    hint.classList.remove('show');

    // 3. 逐行写
    for (var idx = 0; idx < cfg.lines.length; idx++) {
      if (myRun !== runId) return;
      var item = cfg.lines[idx];
      if (item.type === 'blank') {
        var blank = document.createElement('span');
        blank.className = 'line blank';
        (item.sign ? signBox : linesBox).appendChild(blank);
        continue;
      }
      if (item.type === 'en') {
        var enBox = document.createElement('span');
        enBox.className = 'line';
        (item.sign ? signBox : linesBox).appendChild(enBox);
        await writeEnglishLine(enBox, item.text, myRun);
      } else if (item.type === 'sign') {
        await buildLine(item.text, myRun, signBox);
      } else {
        await buildLine(item.text, myRun, linesBox);
      }
      if (!skipped && myRun === runId) await wait(cfg.lineGap || 420);
    }

    if (myRun !== runId) return;

    // 4. 收尾
    footer.classList.add('show');
    skipBtn.hidden = true;
    endControls.hidden = false;
    var paper2 = $('paper');
    paper2.scrollTop = 0;
  }

  // 事件
  skipBtn.addEventListener('click', function () {
    skipped = true;
    skipBtn.hidden = true;
    // 强制走完剩余动画：把 runId 保持不变，writing 函数会走静态分支
  });
  $('replayBtn').addEventListener('click', function () { play(); });

  // 启动
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', play);
  } else {
    play();
  }
})();
