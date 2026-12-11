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
  var musicBtn = $('musicBtn');

  var skipped = false;          // 用户点了「直接看信」
  var runId = 0;                // 重看时用于中断上一轮
  var opened = false;           // 封面是否已拆
  document.documentElement.style.setProperty('--ink', cfg.ink || '#22252b');
  $('envTo').textContent = '给 ' + (cfg.to || '你');
  $('coverTo').textContent = cfg.to || '你';
  $('coverTitle').textContent = '有一封信，写给' + (cfg.to || '你');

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
          strokeAnimationSpeed: Math.max(1, (cfg.speed || 5) * 2),
          delayBetweenStrokes: Math.max(6, 60 / (cfg.speed || 5)),
          strokeFadeDuration: 60
        });
        writer.animateCharacter({ onComplete: finish });
        // 逐笔沙沙声：按动画节奏估算每笔起点
        if (cfg.sound !== false && window.LetterAudio) {
          var spd = Math.max(1, (cfg.speed || 5) * 2);
          var per = (500 / spd) + Math.max(6, 60 / (cfg.speed || 5));
          var ns = (STROKES[ch].strokes || []).length;
          for (var k = 0; k < ns; k++) {
            (function (kk) {
              setTimeout(function () {
                if (!skipped && myRun === runId) LetterAudio.scratch(0.1);
              }, kk * per);
            })(k);
          }
        }
        // 兜底：万一 onComplete 不触发，按笔画数估算一个上限时间
        var strokes = (STROKES[ch].strokes || []).length;
        var est = strokes * (300 / Math.max(1, (cfg.speed || 5) * 2)) + 1800;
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
    var chain = Promise.resolve();
    chars.forEach(function (ch) {
      chain = chain.then(function () {
        // 标点黏在前一个字上，避免折行后孤立于行首
        var isPunct = !isHan(ch) && /[，。：；！？、）」』”’]/.test(ch);
        var node = document.createElement('span');
        if (isHan(ch)) {
          node.className = 'hz';
        } else {
          node.className = 'dot';
          node.textContent = ch;
        }
        if (isPunct && line.lastChild && line.lastChild.nodeType === 1) {
          var wrap = document.createElement('span');
          wrap.style.cssText = 'display:inline-block;white-space:nowrap';
          var prev = line.lastChild;
          line.removeChild(prev);
          wrap.appendChild(prev);
          wrap.appendChild(node);
          line.appendChild(wrap);
        } else {
          line.appendChild(node);
        }
        return isHan(ch) ? writeHanInto(node, ch, myRun) : writeDotInto(node, myRun);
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
    // 重看时停掉正在播的录音
    if (voiceAudio && !voiceAudio.paused) {
      voiceAudio.pause();
      voiceAudio.currentTime = 0;
      if (window.LetterAudio) LetterAudio.duck(false);
    }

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

    // 3. 花瓣飘落 + 逐行写
    if (cfg.petals !== false && window.LetterFX) LetterFX.petals(true);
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

    // 4. 收尾：盖章 + 撒花 + 日期落款 + 录音按钮
    if (cfg.stamp && window.LetterFX) LetterFX.stamp(signBox, cfg.stamp);
    if (!skipped && cfg.confetti !== false && window.LetterFX) LetterFX.confetti();
    var now = new Date();
    footer.textContent = now.getFullYear() + '年' + (now.getMonth() + 1) + '月' + now.getDate() + '日 · 写给' + (cfg.to || '你') + ' · 请慢慢读';
    footer.classList.add('show');
    skipBtn.hidden = true;
    endControls.hidden = false;
    // 写完停在信末（落款处），不要弹回顶部
    var paper2 = $('paper');
    paper2.scrollTop = paper2.scrollHeight;
  }

  /* ============ 封面与音频手势 ============ */
  function startMusic() {
    if (cfg.music === false || !window.LetterAudio) return;
    LetterAudio.unlock();
    LetterAudio.startBgm();
    musicBtn.classList.add('playing');
    musicBtn.classList.remove('off');
  }

  function openCover() {
    if (opened) return;
    opened = true;
    startMusic();
    // 录音正在播时，把背景音乐压低
    if (voiceAudio && !voiceAudio.paused && window.LetterAudio) LetterAudio.duck(true);
    $('cover').classList.add('hide');
    setTimeout(play, 350);
  }

  /* 生日数字解锁 */
  var entered = '';
  function renderDigits() {
    var cells = $('lockDigits').children;
    for (var i = 0; i < 4; i++) {
      cells[i].textContent = entered[i] || '';
      cells[i].classList.toggle('filled', !!entered[i]);
    }
  }
  function buildLockpad() {
    var keys = $('lockKeys');
    var labels = ['1','2','3','4','5','6','7','8','9','⌫','0','✓'];
    labels.forEach(function (lb) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = lb;
      if (lb === '⌫') b.className = 'key-del';
      b.addEventListener('click', function () {
        if (!window.LetterAudio) return;
        LetterAudio.unlock(); // 键盘点击也是合法手势，提前激活音频
        LetterAudio.scratch(0.06);
        if (lb === '⌫') { entered = entered.slice(0, -1); renderDigits(); return; }
        if (lb === '✓') { tryUnlock(); return; }
        if (entered.length < 4) { entered += lb; renderDigits(); }
        if (entered.length === 4) tryUnlock();
      });
      keys.appendChild(b);
    });
  }
  function tryUnlock() {
    if (entered.length < 4) return;
    if (entered === String(cfg.birthday)) {
      LetterAudio.unlock();
      if (window.LetterFX) LetterFX.confetti();
      openCover();
    } else {
      var pad = $('lockpad');
      pad.classList.remove('shake');
      void pad.offsetWidth; // 重启动画
      pad.classList.add('shake');
      entered = '';
      renderDigits();
    }
  }

  /* ============ 定时解锁 ============ */
  var timeLocked = false;
  var lockpadBuilt = false;

  function parseOpenAt(str) {
    if (!str) return null;
    // 自己解析，避免 iOS 不认 'YYYY-MM-DD HH:mm' 这种格式
    var m = String(str).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), 0);
    return isNaN(d.getTime()) ? null : d;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function formatCountdown(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var mi = Math.floor(s / 60); var se = s - mi * 60;
    var clock = pad2(h) + ':' + pad2(mi) + ':' + pad2(se);
    return d > 0 ? d + ' 天 ' + clock : clock;
  }

  function enterUnlockedCover() {
    if (cfg.birthday) {
      $('coverCard').hidden = true;
      $('lockpad').hidden = false;
      if (!lockpadBuilt) { buildLockpad(); lockpadBuilt = true; }
    } else {
      $('coverCard').hidden = false;
    }
  }

  function setupTimeLock() {
    var target = parseOpenAt(cfg.openAt);
    if (!target || new Date() >= target) return false;
    timeLocked = true;
    $('coverCard').hidden = true;
    $('lockpad').hidden = true;
    $('timelock').hidden = false;
    var timer = null;
    var tick = function () {
      var diff = target - new Date();
      if (diff <= 0) {
        if (timer) clearInterval(timer);
        timeLocked = false;
        $('timelock').hidden = true;
        enterUnlockedCover();
        return;
      }
      $('countdown').textContent = formatCountdown(diff);
    };
    tick();
    timer = setInterval(tick, 1000);
    return true;
  }

  /* ============ 读信录音 ============ */
  var voiceAudio = null;
  var voiceDone = false;

  function voiceKey() { return cfg.voice ? ('letter-voice-heard:' + cfg.voice) : null; }
  function readVoiceHeard() {
    try { return !!localStorage.getItem(voiceKey()); } catch (e) { return false; }
  }
  function markVoiceHeard() {
    try { localStorage.setItem(voiceKey(), '1'); } catch (e) {}
  }

  function refreshVoiceBtn() {
    if (!cfg.voice) return;
    var btn = $('voiceBtn');
    if (!btn) return;
    if (cfg.voiceOnce && (voiceDone || readVoiceHeard())) {
      btn.textContent = '✓ 这封录音已经听过';
      btn.disabled = true;
      btn.classList.remove('playing');
      btn.classList.add('done');
      return;
    }
    btn.disabled = false;
    btn.classList.remove('done');
    if (voiceAudio && !voiceAudio.paused) {
      btn.textContent = '❚❚ 正在播放…';
      btn.classList.add('playing');
    } else {
      btn.textContent = voiceDone ? '▶ 再听一遍' : '▶ 点我读给你听';
      btn.classList.remove('playing');
    }
  }

  function setupVoice() {
    if (!cfg.voice) return;
    $('voiceBtn').hidden = false;
    refreshVoiceBtn();
  }

  function playVoice() {
    var btn = $('voiceBtn');
    if (!voiceAudio) {
      voiceAudio = new Audio(cfg.voice);
      voiceAudio.preload = 'auto';
      voiceAudio.loop = false;          // 只读一遍，不循环
      voiceAudio.setAttribute('playsinline', '');
      voiceAudio.style.display = 'none';
      document.body.appendChild(voiceAudio);
      voiceAudio.addEventListener('ended', function () {
        voiceDone = true;
        markVoiceHeard();
        if (window.LetterAudio) LetterAudio.duck(false);
        refreshVoiceBtn();
      });
      voiceAudio.addEventListener('error', function () {
        btn.textContent = '录音加载失败';
        btn.classList.remove('playing');
      });
    }
    // 播放中再点 = 停止
    if (!voiceAudio.paused) {
      voiceAudio.pause();
      voiceAudio.currentTime = 0;
      if (window.LetterAudio) LetterAudio.duck(false);
      refreshVoiceBtn();
      return;
    }
    if (window.LetterAudio) LetterAudio.duck(true); // 压低背景音乐
    var p = voiceAudio.play();
    if (p && p.catch) p.catch(function () {});
    btn.textContent = '❚❚ 正在播放…';
    btn.classList.add('playing');
  }

  // 事件
  $('cover').addEventListener('click', function (e) {
    if (timeLocked) return;
    // 配置了生日则走解锁流程，点击封面不出信封
    if (cfg.birthday) return;
    if (e.target.closest && (e.target.closest('.lockpad') || e.target.closest('#voiceBtn'))) return;
    openCover();
  });
  musicBtn.addEventListener('click', function () {
    if (!window.LetterAudio) return;
    LetterAudio.unlock();
    // toggle 自己处理「还没开始 / 正在放 / 已静音」三种情况
    var on = LetterAudio.toggle();
    musicBtn.classList.toggle('playing', on);
    musicBtn.classList.toggle('off', !on);
  });
  skipBtn.addEventListener('click', function () {
    skipped = true;
    skipBtn.hidden = true;
    // 强制走完剩余动画：把 runId 保持不变，writing 函数会走静态分支
  });
  $('replayBtn').addEventListener('click', function () { play(); });

  // 启动
  var lockedByTime = setupTimeLock();
  if (!lockedByTime && cfg.birthday) {
    $('coverCard').hidden = true;
    $('lockpad').hidden = false;
    buildLockpad();
    lockpadBuilt = true;
  }
  if (cfg.voice) {
    $('voiceBtn').addEventListener('click', function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      playVoice();
    });
    setupVoice();
  }
  // 既没有背景音乐也没有录音时，耳机提示没意义
  if (cfg.music === false && !cfg.voice) {
    $('coverEarphone').hidden = true;
    var le = document.querySelector('.lock-earphone');
    if (le) le.hidden = true;
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {});
  }
})();
