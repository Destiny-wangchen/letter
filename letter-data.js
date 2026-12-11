/* ============================================================
   信的内容与开关 —— 改这里就能换成你自己的信
   ------------------------------------------------------------
   type: 'zh'   中文逐笔写
         'en'   英文手写体逐字显现
         'blank'空行
         'sign' 落款（按中文逐笔写，靠右显示）

   speed:   1(慢) ~ 10(飞快)，控制每一笔的速度，5 约一分钟写完
   charGap: 每写完一个字停顿(毫秒)
   lineGap: 每写完一行停顿(毫秒)
   to:      收信人称呼，显示在信封和落款
   birthday:'MMDD' 填 TA 生日即启用「生日解锁」，输对才能拆信
   stamp:   落款印章文字（默认"生日快乐"，null 关闭）
   bgm:     背景音乐文件路径，例 'audio/my-song.mp3'
            留 null 用内置八音盒《生日快乐》；填了就用你自己的录音
   music:   背景音乐总开关
   sound:   写字沙沙声（默认关）
   petals:  写信阶段花瓣飘落
   confetti:写完撒花

   openAt:  定时解锁，例 '2026-12-25 00:00'
            到点之前只能看到倒计时，拆不开；null 不限制
            （注意：读的是手机本地时间，改时间可绕过）
   voice:   读信录音路径，例 'audio/voice.mp3'，null 关闭
   voiceOnce: true = 这封录音只能完整听一次（听完后锁定）
   ============================================================ */
window.LETTER = {
  to: '你',
  speed: 5,
  charGap: 40,
  lineGap: 280,
  ink: '#22252b',
  birthday: null,      // 例: '0725' —— 填了生日数字解锁自动启用
  stamp: '生日快乐',
  bgm: null,           // 例: 'audio/my-song.mp3' —— 你自己的录音
  openAt: '2026-12-13 00:00',        // 例: '2026-12-25 00:00' —— 到点才能拆
  voice: null,         // 例: 'audio/voice.mp3' —— 你读信的录音
  voiceOnce: false,    // true = 只能完整听一次
  music: true,
  sound: false,
  petals: true,
  confetti: true,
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
