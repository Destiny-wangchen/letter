/* 音频引擎
   - 背景音乐：优先播放 letter-data.js 里 bgm 指定的录音文件；
     没配则用 Web Audio 现场合成八音盒版《生日快乐》（无音频文件、离线可用）
   - 写字沙沙声：Web Audio 合成
   注意：微信/iOS 要求首次出声必须在用户手势里，先 unlock() 再播放 */
(function () {
  'use strict';

  var cfg = window.LETTER || {};
  var ctx = null, bgmGain = null, sfxBus = null;
  var bgmTimer = null, bgmOn = false, muted = false;
  var audioEl = null, fadeTimer = null, pauseTimer = null;

  var BEAT = 0.42; // 每拍秒数
  var BGM_LEVEL = 0.25;              // 背景音乐整体音量：1 = 100%，0.25 = 四分之一
  var DUCK_LEVEL = BGM_LEVEL * 0.18; // 录音播放时再压低到 18%
  // [频率, 拍数] —— Happy Birthday 旋律（C 大调）
  var MELODY = [
    [392.00, 0.75], [392.00, 0.25], [440.00, 1], [392.00, 1], [523.25, 1], [493.88, 2],
    [392.00, 0.75], [392.00, 0.25], [440.00, 1], [392.00, 1], [587.33, 1], [523.25, 2],
    [392.00, 0.75], [392.00, 0.25], [783.99, 1], [659.25, 1], [523.25, 1], [493.88, 1], [440.00, 2],
    [698.46, 0.75], [698.46, 0.25], [659.25, 1], [523.25, 1], [587.33, 1], [523.25, 2.5]
  ];
  // 行首低音点缀 [频率, 拍位置]
  var BASS = [[130.81, 0], [196.00, 6], [130.81, 12], [174.61, 19]];

  function useFile() { return !!cfg.bgm; }

  function ensureCtx() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    var master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
    bgmGain = ctx.createGain();
    bgmGain.gain.value = 0.0001;
    bgmGain.connect(master);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(master);
    return ctx;
  }

  /* 八音盒音色：基音 + 二倍频泛音，快速起音、指数衰减 */
  function note(freq, time, dur, vol, type) {
    var o1 = ctx.createOscillator();
    var o2 = ctx.createOscillator();
    var g = ctx.createGain();
    var g2 = ctx.createGain();
    o1.type = type || 'sine';
    o1.frequency.value = freq;
    o2.type = 'sine';
    o2.frequency.value = freq * 2;
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vol, time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(dur, 0.35));
    g2.gain.value = 0.28;
    o1.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(bgmGain);
    var stopAt = time + Math.max(dur, 0.35) + 0.05;
    o1.start(time);
    o2.start(time);
    o1.stop(stopAt);
    o2.stop(stopAt);
  }

  function scheduleMelody() {
    if (!ctx || !bgmOn) return;
    var t0 = ctx.currentTime + 0.1;
    var t = t0;
    for (var i = 0; i < MELODY.length; i++) {
      var f = MELODY[i][0], beats = MELODY[i][1];
      note(f, t, beats * BEAT * 0.85, 0.5);
      t += beats * BEAT;
    }
    for (var j = 0; j < BASS.length; j++) {
      note(BASS[j][0], t0 + BASS[j][1] * BEAT, BEAT * 1.5, 0.16, 'triangle');
    }
    var totalMs = (t - t0) * 1000 + 250;
    bgmTimer = setTimeout(function () {
      if (bgmOn) scheduleMelody();
    }, totalMs);
  }

  /* 录音文件模式：音量淡入淡出 */
  function fadeTo(target, ms) {
    if (!audioEl) return;
    if (fadeTimer) { clearInterval(fadeTimer); fadeTimer = null; }
    var start = audioEl.volume;
    var steps = Math.max(1, Math.round(ms / 40));
    var i = 0;
    fadeTimer = setInterval(function () {
      i++;
      var v = start + (target - start) * (i / steps);
      if (i >= steps) {
        v = target;
        clearInterval(fadeTimer);
        fadeTimer = null;
      }
      audioEl.volume = Math.min(1, Math.max(0, v));
    }, 40);
  }

  function startFileBgm() {
    if (!audioEl) {
      audioEl = new Audio(cfg.bgm);
      audioEl.loop = true;
      audioEl.preload = 'auto';
      audioEl.volume = 0;
      audioEl.setAttribute('playsinline', '');
      audioEl.style.display = 'none';
      document.body.appendChild(audioEl);
    }
    var p = audioEl.play();
    if (p && p.catch) p.catch(function (e) { console.warn('背景音乐播放失败', e); });
    fadeTo(BGM_LEVEL, 900);
  }

  /* 真静音：停止调度 + 音量归零；恢复时重新开始 */
  function stopSynthBgm() {
    if (bgmTimer) { clearTimeout(bgmTimer); bgmTimer = null; }
    if (!ctx) return;
    bgmGain.gain.cancelScheduledValues(ctx.currentTime);
    bgmGain.gain.setValueAtTime(0, ctx.currentTime);
  }

  function resumeSynthBgm() {
    if (!ctx) return;
    bgmGain.gain.cancelScheduledValues(ctx.currentTime);
    bgmGain.gain.setValueAtTime(0, ctx.currentTime);
    bgmGain.gain.linearRampToValueAtTime(BGM_LEVEL, ctx.currentTime + 0.4);
    scheduleMelody();
  }

  window.LetterAudio = {
    /* 在用户手势（click/touchstart）里调用，激活音频上下文 */
    unlock: function () {
      if (!ensureCtx()) return false;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function () {});
      }
      return true;
    },
    startBgm: function () {
      if (bgmOn) return;
      bgmOn = true;
      muted = false;
      if (useFile()) {
        startFileBgm();
        return;
      }
      if (!ctx) return;
      bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      bgmGain.gain.setValueAtTime(0, ctx.currentTime);
      bgmGain.gain.linearRampToValueAtTime(BGM_LEVEL, ctx.currentTime + 0.9);
      scheduleMelody();
    },
    /* 返回 true=现在有声 */
    toggle: function () {
      if (!bgmOn) { this.startBgm(); return true; }
      muted = !muted;
      if (useFile()) {
        if (muted) {
          // 先淡出再暂停，避免「咔」一声；期间又点开则取消暂停
          fadeTo(0, 220);
          if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
          pauseTimer = setTimeout(function () {
            pauseTimer = null;
            if (muted && audioEl) audioEl.pause();
          }, 240);
        } else {
          if (pauseTimer) { clearTimeout(pauseTimer); pauseTimer = null; }
          if (audioEl) {
            var p = audioEl.play();
            if (p && p.catch) p.catch(function () {});
            fadeTo(BGM_LEVEL, 420);
          }
        }
        return !muted;
      }
      if (muted) stopSynthBgm(); else resumeSynthBgm();
      return !muted;
    },
    isOn: function () { return bgmOn && !muted; },
    /* 播放读信录音时压低背景音乐 */
    duck: function (on) {
      if (!bgmOn || muted) return;
      if (useFile()) {
        if (audioEl) fadeTo(on ? DUCK_LEVEL : BGM_LEVEL, 400);
        return;
      }
      if (!ctx) return;
      bgmGain.gain.cancelScheduledValues(ctx.currentTime);
      bgmGain.gain.setValueAtTime(Math.max(bgmGain.gain.value, 0.0001), ctx.currentTime);
      bgmGain.gain.exponentialRampToValueAtTime(on ? DUCK_LEVEL : BGM_LEVEL, ctx.currentTime + 0.4);
    },
    /* 写字沙沙声：短噪声 + 带通滤波，模拟纸面运笔 */
    scratch: function (vol) {
      if (!ctx) return;
      var dur = 0.085;
      var len = Math.floor(ctx.sampleRate * dur);
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 2200 + Math.random() * 1600;
      f.Q.value = 0.7;
      var g = ctx.createGain();
      g.gain.value = vol || 0.1;
      src.connect(f);
      f.connect(g);
      g.connect(sfxBus);
      src.start();
    }
  };
})();
