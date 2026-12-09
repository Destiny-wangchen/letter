/* 视觉效果：花瓣飘落 / 写完撒花 / 落款红印章（纯 CSS 动画，GPU 合成不占 JS） */
(function () {
  'use strict';

  var PETAL_COLORS = [
    ['#f8cdd8', '#f0a7ba'], ['#fdf3d8', '#f5d98f'],
    ['#ffffff', '#eee2d2'], ['#f9d9c0', '#eeb095'], ['#f6e3ec', '#e7b9cf']
  ];

  window.LetterFX = {
    /* 写信阶段的花瓣飘落 */
    petals: function (on) {
      var box = document.getElementById('petals');
      if (on && !box) {
        box = document.createElement('div');
        box.id = 'petals';
        for (var i = 0; i < 14; i++) {
          var p = document.createElement('i');
          p.className = 'petal';
          var c = PETAL_COLORS[i % PETAL_COLORS.length];
          var s = 8 + Math.random() * 9;
          p.style.left = (Math.random() * 100) + 'vw';
          p.style.width = s + 'px';
          p.style.height = (s * 0.82) + 'px';
          p.style.background = 'radial-gradient(circle at 32% 30%, ' + c[0] + ', ' + c[1] + ')';
          p.style.animationDuration = (7 + Math.random() * 5) + 's';
          p.style.animationDelay = (Math.random() * 7) + 's';
          p.style.opacity = (0.45 + Math.random() * 0.4).toFixed(2);
          box.appendChild(p);
        }
        document.body.appendChild(box);
      } else if (!on && box && box.parentNode) {
        box.parentNode.removeChild(box);
      }
    },

    /* 写完撒花：从信纸中部抛撒纸屑 */
    confetti: function () {
      var layer = document.createElement('div');
      layer.className = 'confetti-layer';
      var colors = ['#e58e8e', '#f6d365', '#a8e6cf', '#cfd9df', '#f2a7b3', '#f7d794', '#c8a2e8'];
      for (var i = 0; i < 64; i++) {
        var c = document.createElement('i');
        c.className = 'confetti-piece';
        c.style.background = colors[i % colors.length];
        c.style.left = (50 + Math.random() * 24 - 12) + '%';
        c.style.setProperty('--dx', (Math.random() * 140 - 70) + 'px');
        c.style.setProperty('--dy', (-(Math.random() * 180 + 40)) + 'px');
        c.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
        c.style.animationDelay = (Math.random() * 0.18) + 's';
        var w = 6 + Math.random() * 5;
        c.style.width = w + 'px';
        c.style.height = (w + 2 + Math.random() * 4) + 'px';
        layer.appendChild(c);
      }
      document.body.appendChild(layer);
      setTimeout(function () {
        if (layer.parentNode) layer.parentNode.removeChild(layer);
      }, 3200);
    },

    /* 落款红印章：盖章弹入 */
    stamp: function (container, text) {
      if (!text || !container) return;
      var old = container.querySelector('.stamp');
      if (old) old.parentNode.removeChild(old);
      var s = document.createElement('span');
      s.className = 'stamp';
      s.textContent = text;
      container.appendChild(s);
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { s.classList.add('in'); });
      });
    }
  };
})();
