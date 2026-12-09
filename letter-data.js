/* ============================================================
   信的内容 —— 改这里就能换成你自己的信
   ------------------------------------------------------------
   type: 'zh'   中文逐笔写
         'en'   英文手写体逐字显现
         'blank'空行
         'sign' 落款（按中文逐笔写，靠右显示）
   speed: 1(慢) ~ 10(飞快)，控制每一笔的速度，5 约一分钟写完
   charGap: 每写完一个字停顿(毫秒)
   lineGap: 每写完一行停顿(毫秒)
   ============================================================ */
window.LETTER = {
  to: '你',
  speed: 5,
  charGap: 40,
  lineGap: 280,
  ink: '#22252b',
  lines: [
    { type: 'zh', text: '亲爱的你：' },
    { type: 'blank' },
    { type: 'zh', text: '见字如面。' },
    { type: 'blank' },
    { type: 'zh', text: '提笔写这封信的时候，窗外正好起了风。' },
    { type: 'zh', text: '我想起我们初见，也是这样的天气。' },
    { type: 'blank' },
    { type: 'zh', text: '有些话当面说不出口，' },
    { type: 'zh', text: '就让它慢慢落在纸上吧。' },
    { type: 'blank' },
    { type: 'en', text: "Life isn't about waiting for the storm to pass." },
    { type: 'en', text: "It's about learning to dance in the rain." },
    { type: 'blank' },
    { type: 'zh', text: '愿你在这个忙乱的世界里，' },
    { type: 'zh', text: '依然保有心底那份温柔。' },
    { type: 'blank' },
    { type: 'sign', text: '—— 惦记你的我' }
  ]
};
