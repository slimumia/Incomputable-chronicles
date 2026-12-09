/* =====================================================================
   《不可積編年史》V2.1 應用程式邏輯（app.js）
   - 狀態管理、阻力拉桿、全域主動式封包探測鏡、#TRN-089 延遲引導、
     16:9 景窗（S08 滲漏色差、S09 撕膜剝離、S12 西曬靜默與鐵餅乾盒互動）、
     Web Audio 合成音效引擎
   ===================================================================== */
(() => {
  'use strict';

  const { OFFICIAL_SUMMARIES, NOTICES, KEYWORD_GROUPS, SLICES, ASSET_FALLBACKS = {} } = window.CHRONICLE_DATA;
  const PEIJUN_ARCHIVE = window.PEIJUN_ARCHIVE || null;

  /* 標記 #7742 切片所屬主檔，並建立 #8104 許珮君相容轉換層（不更動 data_peijun.js 原文） */
  SLICES.forEach(s => {
    if (!s.archiveId) s.archiveId = s.isTraining ? '#TRN-089' : '#7742';
  });

  function buildPeijunSlices(archive) {
    if (!archive || !Array.isArray(archive.slices)) return [];
    const birthYear = archive.birthYear || 1970;
    return archive.slices.map(ps => {
      const kws = Array.isArray(ps.keywords) ? ps.keywords : [];
      const coldSummary = ps.anomalyReason
        ? ps.anomalyReason
        : `${ps.year} 年於${ps.location}之例行壓縮紀錄。歸類：例行封存。`;
      const objects = (ps.objects || []).map((o, idx) => {
        const hay = `${o.label} ${o.note}`;
        const matchedTags = kws.filter(k => hay.includes(k));
        if (!matchedTags.length && idx === 0 && kws.length) matchedTags.push(kws[0]);
        return {
          id: o.id,
          label: o.label,
          hint: '點擊觀察現場細節',
          monologue: o.note,
          tags: matchedTags
        };
      });
      return {
        id: ps.id,
        archiveId: archive.id || '#8104',
        isPeijun: true,
        isTraining: false,
        yearLabel: String(ps.year),
        yearNum: ps.year,
        timestamp: `${ps.year} · ${ps.id}`,
        age: `${ps.year - birthYear} 歲`,
        isPublicDefault: Boolean(ps.isPublicEntry),
        listStatus: ps.initialStatus === 'anomaly' ? 'amber' : 'routine',
        isTrueBug: Boolean(ps.hasBug),
        isFalsePositive: Boolean(ps.isFalsePositive),
        bugType: ps.hasBug ? 'peijun_cliche' : null,
        bugInfo: ps.bugInfo || null,
        crossRef: ps.crossRef || null,
        keywords: kws,
        image: ps.image || null,
        lighting: 'room',
        title: ps.title,
        location: ps.location,
        category: ps.isFalsePositive ? '行為效率異常待覆核' : '例行封存',
        coldSummary,
        artifact: objects[0] ? objects[0].label : ps.title,
        moodClass: '',
        ambientType: 'room',
        discardNoise: [
          `${ps.location}現場環境背景底噪（0.41 MB）`,
          `${ps.year} 年非關鍵感官微幅訊號（0.32 MB）`,
          `跨磁區低權重索引殘留（0.24 MB）`
        ],
        paragraphs: ps.paragraphs || [],
        intro: (ps.paragraphs || []).map(p => p.text),
        objects,
        resonance: () => null,
        dialogueBeat: null,
        choices: null
      };
    });
  }

  const PEIJUN_SLICES = buildPeijunSlices(PEIJUN_ARCHIVE);
  const ALL_SLICES = [...SLICES, ...PEIJUN_SLICES];
  const ARCHIVE_META = {
    '#7742': {
      pill: OFFICIAL_SUMMARIES.MAIN.pill,
      tag: OFFICIAL_SUMMARIES.MAIN.tag,
      text: OFFICIAL_SUMMARIES.MAIN.text,
      placeholder: '輸入關鍵字（如：貓、珍奶、恰恰、餅乾、起子）',
      isPeijun: false
    },
    '#8104': {
      pill: PEIJUN_ARCHIVE ? `${PEIJUN_ARCHIVE.id} ${PEIJUN_ARCHIVE.name} (${PEIJUN_ARCHIVE.birthYear}–)` : '#8104 許珮君 (1970–)',
      tag: '【鎖定官方摘要｜40 字】',
      text: PEIJUN_ARCHIVE ? PEIJUN_ARCHIVE.officialSummary : '',
      placeholder: '輸入關鍵字（如：居留證、電暖器、電鍋、補助案、蘿蔔糕）',
      isPeijun: true
    }
  };

  /* ===================================================================
     1. 純 Web Audio API 合成音效引擎（完整保留 legacy_v2.html 並補上開盒音效）
     =================================================================== */
  class TerminalAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.dragNodes = null;
      this.ambientNodes = null;
      this.ambientFadeTimer = null;
      this.ambientStopTimer = null;
    }
    ensureCtx() {
      if (!this.enabled) return null;
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          this.ctx = new AC();
        }
        if (this.ctx.state === 'suspended') this.ctx.resume();
        return this.ctx;
      } catch {
        return null;
      }
    }
    setEnabled(flag) {
      this.enabled = flag;
      if (!flag) {
        this.stopDragHum(true);
        this.cutAmbient(false);
      }
    }
    playClick(freq = 680, dur = 0.022, vol = 0.028) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.48, now + dur);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.01);
      } catch {}
    }
    playDeny() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        [185, 140].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(f, now + i * 0.075);
          gain.gain.setValueAtTime(0.022, now + i * 0.075);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.065);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + i * 0.075);
          osc.stop(now + i * 0.075 + 0.075);
        });
      } catch {}
    }
    playMemoPing() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        [587.33, 783.99].forEach((f, i) => {
          const st = now + i * 0.09;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, st);
          gain.gain.setValueAtTime(0.0001, st);
          gain.gain.linearRampToValueAtTime(0.02, st + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.22);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(st);
          osc.stop(st + 0.24);
        });
      } catch {}
    }
    playTinSlide() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * 0.22);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          const env = Math.sin((i / len) * Math.PI);
          ch[i] = (Math.random() * 2 - 1) * env * 0.55;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, now);
        bp.frequency.linearRampToValueAtTime(3600, now + 0.2);
        bp.Q.setValueAtTime(3.2, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.23);

        const clink = ctx.createOscillator();
        const cg = ctx.createGain();
        clink.type = 'sine';
        clink.frequency.setValueAtTime(1480, now + 0.14);
        clink.frequency.exponentialRampToValueAtTime(980, now + 0.28);
        cg.gain.setValueAtTime(0.02, now + 0.14);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
        clink.connect(cg);
        cg.connect(ctx.destination);
        clink.start(now + 0.14);
        clink.stop(now + 0.3);
      } catch {}
    }
    /* 明信片翻面時極短促輕微的紙張摩擦聲 */
    playPaperFlip() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const dur = 0.16;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        let prev = 0;
        for (let i = 0; i < len; i++) {
          const t = i / len;
          const env = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.45);
          const white = Math.random() * 2 - 1;
          prev = (prev + 0.35 * white) / 1.35;
          ch[i] = prev * env * 0.72;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(950, now);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1650, now);
        bp.frequency.exponentialRampToValueAtTime(3200, now + dur);
        bp.Q.setValueAtTime(1.4, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.032, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(hp);
        hp.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + dur + 0.01);
      } catch {}
    }
    playTagCollect() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        [520, 720].forEach((f, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const st = now + i * 0.05;
          osc.type = 'sine';
          osc.frequency.setValueAtTime(f, st);
          gain.gain.setValueAtTime(0.0001, st);
          gain.gain.linearRampToValueAtTime(0.022, st + 0.014);
          gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.13);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(st);
          osc.stop(st + 0.15);
        });
      } catch {}
    }
    playSearch(hits) {
      if (hits > 0) {
        this.playClick(600, 0.024, 0.024);
        setTimeout(() => this.playClick(820, 0.032, 0.022), 50);
      } else {
        this.playClick(240, 0.045, 0.026);
      }
    }
    /* 超商自動門叮咚音效 */
    playDoorChime() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        [659.25, 523.25].forEach((freq, i) => {
          const st = now + i * 0.22;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, st);
          gain.gain.setValueAtTime(0.0001, st);
          gain.gain.linearRampToValueAtTime(0.045, st + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, st + 0.52);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(st);
          osc.stop(st + 0.55);
        });
      } catch {}
    }
    /* 遇到「常模套路補全 BUG」時突兀響起兩秒廉價罐頭鋼琴和弦 */
    playCheesyPiano() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const arp = [261.63, 329.63, 392.0, 493.88, 523.25];
        arp.forEach((freq, i) => {
          const st = now + i * 0.24;
          const o1 = ctx.createOscillator();
          const o2 = ctx.createOscillator();
          const gain = ctx.createGain();
          o1.type = 'sine';
          o2.type = 'triangle';
          o1.frequency.setValueAtTime(freq, st);
          o2.frequency.setValueAtTime(freq * 1.004, st);
          gain.gain.setValueAtTime(0.0001, st);
          gain.gain.linearRampToValueAtTime(0.026, st + 0.024);
          gain.gain.exponentialRampToValueAtTime(0.0001, st + 1.05);
          o1.connect(gain);
          o2.connect(gain);
          gain.connect(ctx.destination);
          o1.start(st);
          o2.start(st);
          o1.stop(st + 1.1);
          o2.stop(st + 1.1);
        });
      } catch {}
    }
    /* 剝離修補檔時的短促電流雜訊聲 */
    playStaticRip() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * 0.26);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.78;
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1850, now);
        bp.frequency.exponentialRampToValueAtTime(280, now + 0.24);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
        src.connect(bp);
        bp.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + 0.26);
      } catch {}
    }
    /* 阻力拉桿拖曳之漸進低頻共鳴 */
    startDragHum() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      this.stopDragHum(true);
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(52, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(140, now);
        lp.Q.setValueAtTime(2.6, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.022, now + 0.08);
        osc.connect(lp);
        lp.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        this.dragNodes = { osc, lp, gainNode: gain, gain: gain.gain, stopTimer: null };
      } catch {}
    }
    updateDragHum(p) {
      if (!this.dragNodes || !this.ctx) return;
      try {
        const now = this.ctx.currentTime;
        const c = Math.max(0, Math.min(1, p));
        this.dragNodes.osc.frequency.setTargetAtTime(52 + c * 102, now, 0.03);
        this.dragNodes.lp.frequency.setTargetAtTime(140 + c * 480, now, 0.03);
        this.dragNodes.gain.setTargetAtTime(0.018 + c * 0.036, now, 0.03);
      } catch {}
    }
    stopDragHum(immediate = false) {
      if (!this.dragNodes || !this.ctx) return;
      const ref = this.dragNodes;
      this.dragNodes = null;
      if (ref.stopTimer) {
        clearTimeout(ref.stopTimer);
        ref.stopTimer = null;
      }
      try {
        const now = this.ctx.currentTime;
        ref.gain.cancelScheduledValues(now);
        if (immediate) {
          ref.gain.setValueAtTime(0.0001, now);
          try { ref.osc.stop(); } catch {}
          try { ref.osc.disconnect(); } catch {}
          try { ref.gainNode.disconnect(); } catch {}
        } else {
          ref.gain.setValueAtTime(Math.max(0.0001, ref.gain.value), now);
          ref.gain.linearRampToValueAtTime(0.0001, now + 0.025);
          ref.stopTimer = setTimeout(() => {
            ref.stopTimer = null;
            try { ref.osc.stop(); } catch {}
            try { ref.osc.disconnect(); } catch {}
            try { ref.gainNode.disconnect(); } catch {}
          }, 40);
        }
      } catch {
        try { ref.osc.stop(); } catch {}
        try { ref.osc.disconnect(); } catch {}
        try { ref.gainNode.disconnect(); } catch {}
      }
    }
    playUnfoldRelease() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(155, now);
        osc.frequency.exponentialRampToValueAtTime(46, now + 0.28);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.34);
      } catch {}
    }
    /* 環境底噪合成：雨聲、電扇低鳴、捷運／國光號微震、室內冷氣（150Hz 高通濾除低頻悶響＋約 5 秒自然淡出） */
    startAmbient(type = 'room') {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      this.cutAmbient(false);
      try {
        const now = ctx.currentTime;
        const size = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, size, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < size; i++) {
          const w = Math.random() * 2 - 1;
          data[i] = (last + 0.035 * w) / 1.035;
          last = data[i];
          data[i] *= 2.1;
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(150, now);
        const flt = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        let extra = null;
        let lfo = null;

        if (type === 'rain') {
          flt.type = 'bandpass';
          flt.frequency.setValueAtTime(860, now);
          flt.Q.setValueAtTime(0.55, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.015, now + 0.6);
        } else if (type === 'mrt' || type === 'diesel') {
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(220, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.018, now + 0.6);
          extra = ctx.createOscillator();
          const eg = ctx.createGain();
          extra.type = 'triangle';
          extra.frequency.setValueAtTime(type === 'mrt' ? 160 : 152, now);
          eg.gain.setValueAtTime(0.006, now);
          extra.connect(eg);
          eg.connect(gain);
          extra.start(now);
        } else if (type === 'fan') {
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(380, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.013, now + 0.6);
          lfo = ctx.createOscillator();
          const lg = ctx.createGain();
          lfo.frequency.setValueAtTime(0.45, now);
          lg.gain.setValueAtTime(72, now);
          lfo.connect(lg);
          lg.connect(flt.frequency);
          lfo.start(now);
        } else {
          flt.type = 'lowpass';
          flt.frequency.setValueAtTime(280, now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.01, now + 0.6);
        }
        noise.connect(hp);
        hp.connect(flt);
        flt.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);
        this.ambientNodes = { noise, hp, flt, gainNode: gain, gain: gain.gain, extra, lfo };

        /* 4.8 秒後於 1.4 秒內平滑淡出，並於 6.3 秒徹底釋放音訊節點 */
        this.ambientFadeTimer = setTimeout(() => {
          this.ambientFadeTimer = null;
          if (!this.ambientNodes || !this.ctx) return;
          try {
            const t = this.ctx.currentTime;
            const g = this.ambientNodes.gain;
            g.cancelScheduledValues(t);
            g.setValueAtTime(Math.max(0.0001, g.value), t);
            g.linearRampToValueAtTime(0.0001, t + 1.4);
          } catch {}
        }, 4800);
        this.ambientStopTimer = setTimeout(() => {
          this.ambientStopTimer = null;
          this.cutAmbient(false);
        }, 6300);
      } catch {}
    }
    /* 摺疊歸檔或逾時淡出時環境音俐落截斷並釋放節點 */
    cutAmbient(withSnap = true) {
      if (this.ambientFadeTimer) {
        clearTimeout(this.ambientFadeTimer);
        this.ambientFadeTimer = null;
      }
      if (this.ambientStopTimer) {
        clearTimeout(this.ambientStopTimer);
        this.ambientStopTimer = null;
      }
      if (this.ambientNodes && this.ctx) {
        try {
          const now = this.ctx.currentTime;
          const n = this.ambientNodes;
          this.ambientNodes = null;
          n.gain.cancelScheduledValues(now);
          n.gain.setValueAtTime(0.0001, now);
          try { n.noise.stop(now + 0.01); n.noise.disconnect(); } catch {}
          if (n.extra) { try { n.extra.stop(now + 0.01); n.extra.disconnect(); } catch {} }
          if (n.lfo) { try { n.lfo.stop(now + 0.01); n.lfo.disconnect(); } catch {} }
          try { n.gainNode.disconnect(); } catch {}
        } catch {
          this.ambientNodes = null;
        }
      }
      if (withSnap) this.playClick(300, 0.02, 0.036);
    }
    /* B3 終局歸檔壓縮：極克制的低頻共鳴脈衝 */
    playArchiveResonance() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const sub = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        sub.type = 'triangle';
        osc.frequency.setValueAtTime(118, now);
        osc.frequency.exponentialRampToValueAtTime(84, now + 1.45);
        sub.frequency.setValueAtTime(59, now);
        sub.frequency.exponentialRampToValueAtTime(42, now + 1.45);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.022, now + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
        osc.connect(gain);
        sub.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        sub.start(now);
        osc.stop(now + 1.58);
        sub.stop(now + 1.58);
      } catch {}
    }
    /* B3 終局星圖節點亮起與檢視微音 */
    playStarTick(freq = 640) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.012, now + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
      } catch {}
    }
  }
  const audio = new TerminalAudio();

  /* ===================================================================
     2. 遊戲核心狀態（嚴格零計分板、零總數百分比、單檔 6 格算繪配額）
     =================================================================== */
  const MAX_QUOTA = 6;
  function createState(keepTags = null) {
    return {
      mode: 'login', // 'login' | 'training' | 'main' | 'endgame'
      activeArchiveId: '#7742',     // '#7742' | '#8104'
      peijunUnlocked: Boolean(PEIJUN_ARCHIVE && PEIJUN_ARCHIVE.defaultUnlocked),
      selectedSliceByArchive: { '#7742': 'S01', '#8104': 'P01' },
      quota: MAX_QUOTA,
      discoveredIds: new Set(ALL_SLICES.filter(s => !s.isTraining && s.isPublicDefault).map(s => s.id)),
      newlyDiscoveredIds: new Set(),
      unfoldedIds: new Set(),
      unfoldHistory: [],
      searchedKeywords: [],
      inspectedObjects: {},
      sampledObjects: {},           // 有圖切片經景窗點圖採樣後解鎖之物件 ID Set
      rawInspectedObjects: {},
      scannedProbes: {},            // 每個切片已被封包探測鏡掃描過的段落鍵值 Set
      strippedBugs: new Set(),      // 已執行剝離修補檔／切斷資產指標的切片 ID
      dismissedAmberIds: new Set(), // 已透過「駁回系統異常」解除黃燈標記的切片 ID
      signoffRejectMsg: {},         // 公務退件提示訊息（未檢出封包異常不予立案）
      viewportScanFeedback: null,   // 景窗內封包探測結果提示 { sliceId, text }
      debugHotspotMode: false,      // Shift + D 熱點對位除錯模式
      debugMeasurement: null,       // 除錯模式最後一次框選或單擊座標
      debugS12Branch: null,         // Shift + D S12 預覽分岐覆寫（null | settled_distance | raw_ache | shelved_fatigue）
      debugS12Washers: null,        // Shift + D S12 預覽墊片覆寫（null | true | false）
      s09Peeling: false,            // S09 正在執行撕膜動畫
      s09PeelDone: false,           // S09 撕膜動畫已完成
      s09PeelTimer: null,
      choicesBySlice: {},
      s06Choice: null,
      s06PostcardFlipped: false,    // S06 里昂明信片 3D 翻面狀態
      s12TinOpen: false,            // S12 丹麥鐵餅乾盒蓋是否滑開
      s12SelectedProp: null,        // S12 盒內當前點擊檢視的物件（'card' | 'washers' | null）
      signedOffSlices: {},
      v43Orders: [],
      rawInspectMode: false,
      clipboardTags: keepTags ? [...keepTags] : [],
      justAddedTag: null,
      searchQuery: '',
      searchHits: null,
      selectedSliceId: 'S01',
      viewportState: 'summary',     // 'summary' | 'runtime' | 'receipt'
      s12PauseDone: false,
      s12PauseActive: false,
      s12Timer: null,
      trnMemoTimer: null,           // #TRN-089 讀完停頓 5 秒延遲引導計時器
      trnMemoShown: false,
      trnCheckHuman: false,
      trnCheckBug: false,
      privateNoteDraft: '',
      privateNoteSaved: '',
      cheesyPlayedFor: new Set(),
      endgameTimers: []
    };
  }
  let state = createState();

  /* ===================================================================
     3. DOM 參照與通用工具函式
     =================================================================== */
  const el = {
    viewLogin: document.getElementById('view-login'),
    pledgeCheckbox: document.getElementById('pledgeCheckbox'),
    startTrainingBtn: document.getElementById('startTrainingBtn'),
    decoyUnlockBtn: document.getElementById('decoyUnlockBtn'),
    decoyFeedback: document.getElementById('decoyFeedback'),
    skipTrainingBtn: document.getElementById('skipTrainingBtn'),

    appShell: document.getElementById('app-shell'),
    fileIdPill: document.getElementById('fileIdPill'),
    readonlyPillBtn: document.getElementById('readonlyPillBtn'),
    quotaContainer: document.getElementById('quotaContainer'),
    quotaSquares: document.getElementById('quotaSquares'),
    quotaText: document.getElementById('quotaText'),
    noticesBtn: document.getElementById('noticesBtn'),
    audioBtn: document.getElementById('audioBtn'),
    endgameBtn: document.getElementById('endgameBtn'),
    summaryStripTag: document.getElementById('summaryStripTag'),
    summaryStripText: document.getElementById('summaryStripText'),

    viewWorkspace: document.getElementById('view-workspace'),
    archiveTabs: document.getElementById('archiveTabs'),
    searchPanel: document.getElementById('searchPanel'),
    searchForm: document.getElementById('searchForm'),
    searchInput: document.getElementById('searchInput'),
    resetSearchBtn: document.getElementById('resetSearchBtn'),
    searchStatus: document.getElementById('searchStatus'),
    sliceList: document.getElementById('sliceList'),
    clipboardPanel: document.getElementById('clipboardPanel'),
    clipboardTags: document.getElementById('clipboardTags'),
    viewport: document.getElementById('viewport'),
    viewEndgame: document.getElementById('view-endgame'),

    noticesModal: document.getElementById('noticesModal'),
    noticesBody: document.getElementById('noticesBody'),
    closeNoticesBtn: document.getElementById('closeNoticesBtn'),

    colleagueMemo: document.getElementById('colleagueMemo'),
    colleagueMemoText: document.getElementById('colleagueMemoText'),
    dismissMemoBtn: document.getElementById('dismissMemoBtn'),
    memoOpenRawBtn: document.getElementById('memoOpenRawBtn'),

    toast: document.getElementById('toast')
  };

  let toastTimer = null;
  function showToast(msg, durationMs = 2900) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), durationMs);
  }
  function esc(str) {
    return str == null ? '' : String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function getSlice(id) {
    return ALL_SLICES.find(s => s.id === id);
  }
  function getArchiveSlices(archiveId) {
    return ALL_SLICES.filter(s => !s.isTraining && s.archiveId === archiveId);
  }
  function ensureSliceSets(sliceId) {
    if (!state.inspectedObjects[sliceId]) state.inspectedObjects[sliceId] = new Set();
    if (!state.sampledObjects[sliceId]) state.sampledObjects[sliceId] = new Set();
    if (!state.rawInspectedObjects[sliceId]) state.rawInspectedObjects[sliceId] = new Set();
    if (!state.scannedProbes[sliceId]) state.scannedProbes[sliceId] = new Set();
  }
  function hasVisualHotspots(slice) {
    return Boolean(slice && slice.image && Array.isArray(slice.hotspots) && slice.hotspots.length > 0);
  }
  function getSlicePhase(slice) {
    if (!slice) return 'all';
    if (slice.id === 'S09' && slice.clicheImage) {
      return state.strippedBugs.has('S09') ? 'real' : 'cliche';
    }
    return 'all';
  }
  function isHotspotActive(slice, hs) {
    if (!hs) return false;
    if (slice.id === 'S09' && hs.isBugTarget && hs.activePhase === 'cliche') {
      return state.rawInspectMode && getSlicePhase(slice) === 'cliche';
    }
    if (!hs.activePhase || hs.activePhase === 'all') return true;
    return hs.activePhase === getSlicePhase(slice);
  }
  async function copyTextToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
  function clearS12Timer() {
    if (state.s12Timer) {
      clearInterval(state.s12Timer);
      state.s12Timer = null;
    }
    state.s12PauseActive = false;
  }
  function clearTrnMemoTimer() {
    if (state.trnMemoTimer) {
      clearTimeout(state.trnMemoTimer);
      state.trnMemoTimer = null;
    }
  }
  function clearEndgameTimers() {
    if (state.endgameTimers && state.endgameTimers.length) {
      state.endgameTimers.forEach(t => clearTimeout(t));
      state.endgameTimers = [];
    }
  }
  function hideColleagueMemo() {
    el.colleagueMemo.classList.remove('visible');
    el.colleagueMemo.setAttribute('aria-hidden', 'true');
  }
  function showColleagueMemo(reason = 'pause') {
    if (state.mode !== 'training' || state.viewportState !== 'runtime') return;
    if (state.strippedBugs.has('TRN01')) return;
    clearTrnMemoTimer();
    state.trnMemoShown = true;
    const msg = reason === 'early_close'
      ? '「等等，別急著結案——剛才大夜班工讀生講的那段茶葉蛋金句你不覺得文青到很詭異嗎？先打開右上角『檢視封包層 (Raw Inspect)』，點那段台詞掃描看看。」'
      : '「欸新人，看那麼久是不是也覺得怪怪的？大夜班工讀生半夜一點半哪會講什麼茶葉蛋哲理——打開右上角『檢視封包層 (Raw Inspect)』，點一下那段台詞掃描看看。」';
    el.colleagueMemoText.textContent = msg;
    el.colleagueMemo.classList.add('visible');
    el.colleagueMemo.setAttribute('aria-hidden', 'false');
    audio.playMemoPing();
  }
  function scheduleTrnMemo(delayMs = 5200) {
    clearTrnMemoTimer();
    if (state.mode !== 'training' || state.viewportState !== 'runtime') return;
    if (state.strippedBugs.has('TRN01')) return;
    state.trnMemoTimer = setTimeout(() => {
      showColleagueMemo('pause');
    }, delayMs);
  }

  /* 渲染 3 則《局內公告》 */
  function renderNotices() {
    el.noticesBody.innerHTML = NOTICES.map(n => `
      <div class="notice-item">
        <div class="notice-title">${esc(n.title)}</div>
        <p class="notice-body">${esc(n.body)}</p>
      </div>
    `).join('');
  }

  /* 依本輪實際展開過的切片，在 S12 靜默第 6 秒組合一句克制聯想 */
  function buildS12DynamicThought() {
    const pieces = [];
    if (state.unfoldedIds.has('S03')) pieces.push('以前補習街紅茶店那台一直掉卡的占卜機');
    if (state.unfoldedIds.has('S04')) pieces.push('台北西站月台熱烘烘的國光號柴油味');
    if (state.unfoldedIds.has('S05')) pieces.push('濱江花市三盆一百的小仙人掌');
    if (state.unfoldedIds.has('S07') || state.unfoldedIds.has('S08')) pieces.push('煎得邊緣恰恰的蒜蓉醬油蘿蔔糕');
    if (state.unfoldedIds.has('S09')) pieces.push('巷口麵包店那塊不知道還在不在的木心板');
    if (state.unfoldedIds.has('S10')) pieces.push('五金行老闆堅持比較耐用的紅柄起子');
    if (state.unfoldedIds.has('S11')) pieces.push('自助洗衣店剛烘好熱呼呼的毛巾');

    if (!pieces.length) {
      return '西曬的光照久了眼睛有點花。搬空之後才發現這間住了快二十年的客廳其實也沒多大。';
    }
    const picked = pieces.slice(0, 2).join('，還有');
    return `西曬的光照久了眼睛有點花。……奇怪，剛剛突然想到${picked}。`;
  }

  /* 取得 S12 鐵盒目前生效狀態（一般模式讀真實進度，Shift+D 除錯模式允許即時覆寫驗收） */
  function getEffectiveS12State() {
    const devActive = Boolean(state.debugHotspotMode && state.selectedSliceId === 'S12');
    const s06Choice = (devActive && state.debugS12Branch !== null) ? state.debugS12Branch : state.s06Choice;
    const hasWashers = (devActive && state.debugS12Washers !== null) ? state.debugS12Washers : state.unfoldedIds.has('S10');
    const isDevOverride = devActive && (state.debugS12Branch !== null || state.debugS12Washers !== null);
    return { s06Choice, hasWashers, isDevOverride };
  }

  /* 依 S06 心境選擇與 S10 展開紀錄，回傳 S12 丹麥鐵餅乾盒實物圖資、標籤與點擊觀察字句 */
  function getTinEvidenceMeta(slice) {
    const eff = getEffectiveS12State();
    const tp = (slice && slice.tinProps) || {
      branchA: './assets/prop_s06_a.png',
      branchB: './assets/prop_s06_b.png',
      branchC: './assets/prop_s06_c.png',
      washers: './assets/prop_washers.png'
    };

    let branchClass = 'branch-a';
    let cardImg = tp.branchA;
    let cardAlt = '與舊火車票別在一起的里昂明信片';
    let label = '盒內物證清單｜夾著舊車票的里昂明信片';
    let cardDetailTag = '盒內物證檢視 // 里昂明信片與台鐵硬票';
    let cardDetailText = '夾在一疊過期台鐵硬票與發票中間，邊角沒什麼折損，紙面只有放久自然泛黃的痕跡。';

    if (eff.s06Choice === 'settled_distance') {
      branchClass = 'branch-a';
      cardImg = tp.branchA;
      cardAlt = '以迴紋針與舊車票別在一起的里昂明信片';
      label = '盒內物證清單｜里昂明信片與舊台鐵車票以迴紋針平順別好';
      cardDetailTag = '盒內物證檢視 // 里昂明信片與舊車票';
      cardDetailText = '明信片邊角沒什麼折損，跟過期台鐵硬票用迴紋針別在一起，紙面只有放久自然泛黃的痕跡。';
    } else if (eff.s06Choice === 'raw_ache') {
      branchClass = 'branch-b';
      cardImg = tp.branchB;
      cardAlt = '被藍筆塗劃並揉出折痕的里昂明信片';
      label = '盒內物證清單｜被藍筆塗劃並揉出折痕的里昂明信片';
      cardDetailTag = '盒內物證檢視 // 塗劃揉皺的里昂明信片';
      cardDetailText = '正面被快斷水的藍原子筆來回劃得亂七八糟，邊緣有當年捏皺又勉強攤平的裂痕，指尖摸起來粗粗的。';
    } else if (eff.s06Choice === 'shelved_fatigue') {
      branchClass = 'branch-c';
      cardImg = tp.branchC;
      cardAlt = '背面右下角留著淡黃色圓形水杯印的明信片';
      label = '盒內物證清單｜背面右下角留著淡黃水杯印的里昂明信片';
      cardDetailTag = '盒內物證檢視 // 留著水杯印的明信片背面';
      cardDetailText = '背面右下角印著一圈早乾透的淡黃色水杯印，把收件欄邊緣暈開了一小塊，大概是當年壓在冰水馬克杯底下留的。';
    }

    if (eff.hasWashers) label += ' ＋ 五金行雜牌金屬墊片';
    if (eff.isDevOverride) label = `[ DEV 預覽 ] ${label}`;

    return {
      label,
      branchClass,
      cardImg,
      cardAlt,
      washersImg: tp.washers,
      hasWashers: eff.hasWashers,
      effectiveState: eff,
      cardDetailTag,
      cardDetailText,
      washersDetailTag: '盒內物證檢視 // 五金行雜牌金屬墊片',
      washersDetailText: '幾年前五金行老闆隨手抓給他的雜牌金屬墊片，隨鐵盒晃動發出叮叮噹噹的碰撞聲。'
    };
  }

  /* 解鎖平行檔案 #8104 許珮君（三條件任一觸發，僅通知一次） */
  function unlockPeijunArchive(silent = false) {
    if (!PEIJUN_ARCHIVE || state.peijunUnlocked) return false;
    state.peijunUnlocked = true;
    renderArchiveTabs();
    if (!silent) {
      audio.playMemoPing();
      showToast('[ 偵測到高關聯封包參照：已掛載 #8104 許珮君 唯讀存取權限 ]', 4600);
    }
    return true;
  }

  function renderArchiveTabs() {
    if (!el.archiveTabs) return;
    const showTabs = Boolean(state.mode === 'main' && state.peijunUnlocked && PEIJUN_ARCHIVE);
    el.archiveTabs.classList.toggle('hidden', !showTabs);
    if (!showTabs) return;
    el.archiveTabs.querySelectorAll('[data-archive-id]').forEach(btn => {
      const aid = btn.getAttribute('data-archive-id');
      const isAct = aid === state.activeArchiveId;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
  }

  function switchArchive(archiveId) {
    if (!ARCHIVE_META[archiveId]) return;
    if (archiveId === '#8104' && !state.peijunUnlocked) return;
    if (state.mode !== 'main') return;
    if (state.activeArchiveId === archiveId) return;

    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    audio.cutAmbient(false);
    audio.playClick(archiveId === '#8104' ? 760 : 620, 0.024, 0.026);

    state.selectedSliceByArchive[state.activeArchiveId] = state.selectedSliceId;
    state.activeArchiveId = archiveId;
    state.searchQuery = '';
    state.searchHits = null;
    el.searchInput.value = '';
    state.viewportState = 'summary';
    state.rawInspectMode = false;
    state.viewportScanFeedback = null;

    const list = getArchiveSlices(archiveId);
    const savedId = state.selectedSliceByArchive[archiveId];
    const valid = list.find(s => s.id === savedId && state.discoveredIds.has(s.id)) || list.find(s => state.discoveredIds.has(s.id)) || list[0];
    if (valid) state.selectedSliceId = valid.id;

    renderAll();
  }

  /* Shift + D 開發者除錯列：
     - 主終端機／終局模式提供 [ 強制解鎖／切換 #8104 ] 與兩顆 B3 終局快速驗收鈕
     - 停留在 S12 展開現場時同步顯示鐵盒分岐 A/B/C 與墊片快速切換鈕 */
  function syncS12DevBar() {
    const existing = document.getElementById('s12DevBar');
    const shouldShow = Boolean(state.debugHotspotMode && (state.mode === 'main' || state.mode === 'endgame'));
    if (!shouldShow) {
      if (existing) existing.remove();
      return;
    }

    const onS12Runtime = state.mode === 'main' && state.viewportState === 'runtime' && state.selectedSliceId === 'S12';
    const eff = getEffectiveS12State();
    const activeBranch = eff.s06Choice || 'settled_distance';
    let bar = existing;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 's12DevBar';
      bar.className = 's12-dev-bar fade-up';
      document.body.appendChild(bar);
    }

    const peijunBtnLabel = state.activeArchiveId === '#8104'
      ? '[ 強制解鎖／切換 #8104（目前：#8104，點此回 #7742） ]'
      : '[ 強制解鎖／切換 #8104 ]';

    const s12ControlsHtml = onS12Runtime ? `
      <span class="s12-dev-title" style="margin-left:4px;">S12 鐵盒：</span>
      <button type="button" class="s12-dev-btn ${activeBranch === 'settled_distance' ? 'active' : ''}" data-dev-s12-branch="settled_distance">[ 預覽分支 A ]</button>
      <button type="button" class="s12-dev-btn ${activeBranch === 'raw_ache' ? 'active' : ''}" data-dev-s12-branch="raw_ache">[ 預覽分支 B ]</button>
      <button type="button" class="s12-dev-btn ${activeBranch === 'shelved_fatigue' ? 'active' : ''}" data-dev-s12-branch="shelved_fatigue">[ 預覽分支 C ]</button>
      <button type="button" class="s12-dev-btn ${eff.hasWashers ? 'wash-on' : ''}" data-dev-s12-washers="toggle">[ 切換墊片：${eff.hasWashers ? '有' : '無'} ]</button>
    ` : '';

    bar.innerHTML = `
      <span class="s12-dev-title">DEV [Shift+D]</span>
      ${PEIJUN_ARCHIVE ? `<button type="button" id="devTogglePeijunBtn" class="s12-dev-btn ${state.activeArchiveId === '#8104' ? 'wash-on' : ''}">${peijunBtnLabel}</button>` : ''}
      <button type="button" id="devPreviewEndgameDualBtn" class="s12-dev-btn ${state.mode === 'endgame' && state.peijunUnlocked ? 'active' : ''}">[ 預覽終局（雙檔全亮星圖） ]</button>
      <button type="button" id="devPreviewEndgameSingleBtn" class="s12-dev-btn ${state.mode === 'endgame' && !state.peijunUnlocked ? 'active' : ''}">[ 預覽終局（僅單檔未解鎖） ]</button>
      ${s12ControlsHtml}
    `;

    const togglePeijunBtn = bar.querySelector('#devTogglePeijunBtn');
    if (togglePeijunBtn) {
      togglePeijunBtn.addEventListener('click', () => {
        if (state.mode === 'endgame') {
          clearEndgameTimers();
          state.mode = 'main';
          el.viewEndgame.classList.add('hidden');
          el.viewWorkspace.classList.remove('hidden');
        }
        if (!state.peijunUnlocked) {
          unlockPeijunArchive(false);
        }
        const target = state.activeArchiveId === '#8104' ? '#7742' : '#8104';
        switchArchive(target);
      });
    }

    const previewDualBtn = bar.querySelector('#devPreviewEndgameDualBtn');
    if (previewDualBtn) {
      previewDualBtn.addEventListener('click', () => {
        state.peijunUnlocked = true;
        ['S01', 'S02', 'S03', 'S04', 'S06', 'S07', 'S09', 'S10', 'S12', 'P01', 'P02', 'P03', 'P04', 'P05', 'P07', 'P08'].forEach(id => {
          state.discoveredIds.add(id);
          state.unfoldedIds.add(id);
        });
        ['S02', 'S07', 'S09', 'P04'].forEach(id => state.strippedBugs.add(id));
        ['S01', 'P03', 'P05'].forEach(id => state.dismissedAmberIds.add(id));
        state.signedOffSlices['S02'] = { receiptTitle: '演算法維運組回執｜工單 #QA-7742-S02', receiptCode: 'ERR-7742-S02-CLICHE', kind: 'bug' };
        state.signedOffSlices['S07'] = { receiptTitle: '演算法維運組回執｜工單 #QA-7742-S07', receiptCode: 'ERR-7742-S07-BLEED', kind: 'bug' };
        state.signedOffSlices['S09'] = { receiptTitle: '演算法維運組回執｜工單 #QA-7742-S09', receiptCode: 'ERR-7742-S09-CLICHE', kind: 'bug' };
        state.signedOffSlices['P04'] = { receiptTitle: '演算法維運組回執｜ERR-8104-P04-CLICHE', receiptCode: 'ERR-8104-P04-CLICHE', kind: 'bug' };
        state.s06Choice = state.s06Choice || 'settled_distance';
        if (!state.unfoldHistory.length) {
          const s01 = getSlice('S01');
          if (s01) state.unfoldHistory.push({ id: s01.id, yearLabel: s01.yearLabel, yearNum: s01.yearNum, age: s01.age, title: s01.title, artifact: s01.artifact, shortLog: '' });
        }
        enterEndgame();
      });
    }

    const previewSingleBtn = bar.querySelector('#devPreviewEndgameSingleBtn');
    if (previewSingleBtn) {
      previewSingleBtn.addEventListener('click', () => {
        state.peijunUnlocked = false;
        state.activeArchiveId = '#7742';
        state.unfoldedIds = new Set(['S01', 'S03', 'S04', 'S12']);
        state.strippedBugs = new Set();
        state.dismissedAmberIds = new Set(['S01']);
        state.signedOffSlices = {};
        state.s06Choice = null;
        if (!state.unfoldHistory.length) {
          const s01 = getSlice('S01');
          if (s01) state.unfoldHistory.push({ id: s01.id, yearLabel: s01.yearLabel, yearNum: s01.yearNum, age: s01.age, title: s01.title, artifact: s01.artifact, shortLog: '' });
        }
        enterEndgame();
      });
    }

    if (onS12Runtime) {
      const applyAndRefreshS12 = () => {
        const slice = getSlice('S12');
        if (!slice) return;
        ensureSliceSets('S12');
        state.sampledObjects['S12'].add('s12_tin');
        state.inspectedObjects['S12'].add('s12_tin');
        state.s12TinOpen = true;
        const prevTop = el.viewport.scrollTop;
        renderRuntimeViewport(slice);
        if (prevTop < 120) {
          const cardEl = document.getElementById('objCard_s12_tin');
          if (cardEl) cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          el.viewport.scrollTop = prevTop;
        }
      };

      bar.querySelectorAll('[data-dev-s12-branch]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.debugS12Branch = btn.getAttribute('data-dev-s12-branch');
          state.s12SelectedProp = 'card';
          audio.playClick(760, 0.02, 0.022);
          applyAndRefreshS12();
        });
      });

      const washBtn = bar.querySelector('[data-dev-s12-washers]');
      if (washBtn) {
        washBtn.addEventListener('click', () => {
          const cur = getEffectiveS12State().hasWashers;
          state.debugS12Washers = !cur;
          if (!state.debugS12Washers && state.s12SelectedProp === 'washers') {
            state.s12SelectedProp = null;
          } else if (state.debugS12Washers) {
            state.s12SelectedProp = 'washers';
          }
          audio.playClick(state.debugS12Washers ? 860 : 520, 0.02, 0.022);
          applyAndRefreshS12();
        });
      }
    }
  }

  /* ===================================================================
     4. 模式切換：入職測試 / 正式主檔案 / 終局雙視窗對照
     =================================================================== */
  function enterTrainingMode() {
    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    audio.playClick(640, 0.026, 0.028);
    state.mode = 'training';
    state.selectedSliceId = 'TRN01';
    state.viewportState = 'summary';
    state.rawInspectMode = false;
    el.viewLogin.classList.add('hidden');
    el.appShell.classList.remove('hidden');
    el.viewWorkspace.classList.remove('hidden');
    el.viewEndgame.classList.add('hidden');
    renderAll();
  }

  function enterMainMode(toastMsg = '正式派工：#7742 陳建明（核撥 6 格抽樣算繪配額）') {
    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    audio.cutAmbient(false);
    audio.playClick(700, 0.026, 0.028);
    state.mode = 'main';
    state.activeArchiveId = '#7742';
    state.selectedSliceId = 'S01';
    state.selectedSliceByArchive['#7742'] = 'S01';
    state.viewportState = 'summary';
    state.rawInspectMode = false;
    state.searchQuery = '';
    state.searchHits = null;
    el.searchInput.value = '';
    el.viewLogin.classList.add('hidden');
    el.appShell.classList.remove('hidden');
    el.viewWorkspace.classList.remove('hidden');
    el.viewEndgame.classList.add('hidden');
    renderAll();
    if (toastMsg) showToast(toastMsg);
  }

  function enterEndgame() {
    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    audio.cutAmbient(false);
    audio.playClick(540, 0.026, 0.028);
    state.mode = 'endgame';
    syncS12DevBar();
    el.viewWorkspace.classList.add('hidden');
    el.viewEndgame.classList.remove('hidden');
    renderTopBar();
    renderEndgame();
  }

  /* ===================================================================
     5. 10 組模糊關鍵字檢索與詞彙剪貼簿
     =================================================================== */
  function runSearch(raw) {
    if (state.mode !== 'main') return;
    const q = raw.trim().replace(/^#/, '');
    const ql = q.toLowerCase();
    el.searchInput.value = q;
    state.searchQuery = q;

    if (!ql) {
      state.searchHits = null;
      renderLeftColumn();
      if (state.viewportState === 'summary') renderViewport();
      return;
    }

    if (!state.searchedKeywords.includes(q)) {
      state.searchedKeywords.push(q);
    }

    const activeList = getArchiveSlices(state.activeArchiveId);
    const matched = new Set();

    if (state.activeArchiveId === '#7742') {
      KEYWORD_GROUPS.forEach(group => {
        const hit = group.synonyms.some(syn => {
          const sl = syn.toLowerCase();
          return sl.includes(ql) || ql.includes(sl);
        });
        if (hit) group.slices.forEach(id => matched.add(id));
      });
    } else {
      /* #8104 許珮君：比對各切片 keywords、標題、地點、物件名稱與關鍵字群 */
      activeList.forEach(s => {
        const kws = s.keywords || [];
        const kwHit = kws.some(kw => {
          const kl = kw.toLowerCase();
          return kl.includes(ql) || ql.includes(kl);
        });
        if (kwHit) matched.add(s.id);
      });
    }

    /* 防呆：也允許搜尋地標與摘要實詞（過濾官僚常用停用詞） */
    const stopWords = ['歸類', '對象', '期間', '異常', '進行', '檔案', '紀錄', '未影響', '無效', '常態'];
    if (ql.length >= 2 && !stopWords.includes(ql)) {
      activeList.forEach(s => {
        const objText = (s.objects || []).map(o => o.label).join(' ');
        const hay = `${s.title} ${s.coldSummary} ${s.location} ${objText}`.toLowerCase();
        if (hay.includes(ql)) matched.add(s.id);
      });
    }

    const hits = activeList.filter(s => matched.has(s.id)).map(s => s.id);
    audio.playSearch(hits.length);

    let newlyFound = 0;
    hits.forEach(id => {
      if (!state.discoveredIds.has(id)) {
        state.discoveredIds.add(id);
        state.newlyDiscoveredIds.add(id);
        newlyFound++;
      }
    });

    state.searchHits = hits;
    if (state.viewportState === 'summary' && hits.length && !hits.includes(state.selectedSliceId)) {
      state.selectedSliceId = hits[0];
      state.selectedSliceByArchive[state.activeArchiveId] = hits[0];
    }
    renderLeftColumn(newlyFound);
    if (state.viewportState === 'summary') renderViewport();
  }

  function collectTags(tags) {
    if (!tags || !tags.length) return;
    const added = [];
    tags.forEach(t => {
      if (!state.clipboardTags.includes(t)) {
        state.clipboardTags.push(t);
        state.justAddedTag = t;
        added.push(t);
      }
    });
    if (added.length) {
      audio.playTagCollect();
      renderClipboard();
      showToast(`詞彙剪貼簿已收錄：${added.map(t => '#' + t).join(' ')}`);
      setTimeout(() => { state.justAddedTag = null; }, 1200);
    }
  }

  /* ===================================================================
     6. 頂部列與左欄渲染（V2.1 中性化狀態標籤，絕不提前洩漏 S07/S09/P04）
     =================================================================== */
  function renderTopBar() {
    const isTrn = state.mode === 'training';
    const isEnd = state.mode === 'endgame';
    const isPeijun = !isTrn && !isEnd && state.activeArchiveId === '#8104';
    const meta = isTrn
      ? OFFICIAL_SUMMARIES.TRN
      : (isPeijun ? ARCHIVE_META['#8104'] : ARCHIVE_META['#7742']);

    el.fileIdPill.textContent = meta.pill;
    el.fileIdPill.classList.toggle('trn', isTrn);
    el.fileIdPill.classList.toggle('peijun', isPeijun);
    el.summaryStripTag.textContent = meta.tag;
    el.summaryStripTag.classList.toggle('trn', isTrn);
    el.summaryStripTag.classList.toggle('peijun', isPeijun);
    el.summaryStripText.textContent = meta.text;

    if (isTrn) {
      el.quotaContainer.classList.add('hidden');
      el.endgameBtn.classList.add('hidden');
      return;
    }

    el.quotaContainer.classList.remove('hidden');
    let sq = '';
    for (let i = 0; i < MAX_QUOTA; i++) {
      sq += i < state.quota ? '<span class="q-full">■</span>' : '<span class="q-used">□</span>';
    }
    el.quotaSquares.innerHTML = sq;
    el.quotaText.textContent = `(${state.quota}/${MAX_QUOTA})`;

    el.endgameBtn.classList.remove('hidden');
    if (isEnd) {
      el.endgameBtn.disabled = false;
      el.endgameBtn.textContent = '[ 返回終端機 ]';
      el.endgameBtn.classList.remove('highlight');
    } else {
      const canEnd = state.unfoldHistory.length >= 1 || state.quota <= 0;
      el.endgameBtn.disabled = !canEnd;
      el.endgameBtn.textContent = state.quota <= 0 ? '[ 進入終局雙視窗對照 ]' : '[ 提前提交結案 ]';
      el.endgameBtn.title = canEnd ? '前往終局雙視窗失真對照' : '至少展開 1 筆切片後即可提前結案';
      el.endgameBtn.classList.toggle('highlight', state.quota <= 0);
    }
  }

  function renderSliceStatusBadge(slice, isSummaryHeader = false) {
    if (state.strippedBugs.has(slice.id)) {
      return isSummaryHeader
        ? '<span class="badge badge-cyan">[ 狀態：修補檔已剝離 ]</span>'
        : '<span class="badge badge-cyan">[ 修補檔已剝離 ]</span>';
    }
    if (slice.listStatus === 'amber') {
      if (state.dismissedAmberIds.has(slice.id)) {
        return isSummaryHeader
          ? '<span class="badge badge-dim">[ 系統判定：已解除異常（確認為真實人類行為） ]</span>'
          : '<span class="badge badge-dim">[ 異常已解除 ]</span>';
      }
      return isSummaryHeader
        ? '<span class="badge badge-amber">[ 系統判定：異常待覆核 ]</span>'
        : '<span class="badge badge-amber">[ 異常待覆核 ]</span>';
    }
    return isSummaryHeader
      ? '<span class="badge badge-neutral">[ 系統判定：例行壓縮 ]</span>'
      : '<span class="badge badge-neutral">[ 例行壓縮 ]</span>';
  }

  function renderLeftColumn(newlyFound = 0) {
    const isTrn = state.mode === 'training';
    el.searchPanel.classList.toggle('hidden', isTrn);
    el.clipboardPanel.classList.toggle('hidden', isTrn);
    renderArchiveTabs();

    if (isTrn) {
      const s = getSlice('TRN01');
      const done = Boolean(state.signedOffSlices['TRN01']);
      el.sliceList.innerHTML = `
        <button type="button" class="slice-item selected" data-slice-id="TRN01">
          <div class="slice-top">
            <span class="slice-time"><span>●</span><span>${s.timestamp}</span></span>
            <div class="slice-badges">
              ${done ? '<span class="badge badge-cyan">[ 已簽核 ]</span>' : renderSliceStatusBadge(s, false)}
            </div>
          </div>
          <div class="slice-title">${esc(s.title)}</div>
          <div class="slice-preview">${esc(s.coldSummary)}</div>
        </button>`;
      return;
    }

    const activeMeta = ARCHIVE_META[state.activeArchiveId] || ARCHIVE_META['#7742'];
    el.searchInput.placeholder = activeMeta.placeholder;

    /* 嚴格不顯示總切片數（如 4/12），僅回報本次檢索命中筆數 */
    if (state.searchHits !== null) {
      const cnt = state.searchHits.length;
      if (cnt > 0) {
        el.searchStatus.className = 'search-status hit';
        el.searchStatus.textContent = newlyFound > 0
          ? `本次檢索命中 ${cnt} 筆紀錄（浮現 ${newlyFound} 筆深層折疊索引）。`
          : `本次檢索命中 ${cnt} 筆紀錄。`;
      } else {
        el.searchStatus.className = 'search-status miss';
        el.searchStatus.textContent = '本次檢索命中 0 筆紀錄。可展開現場點擊物件收錄詞彙。';
      }
    } else {
      el.searchStatus.className = 'search-status';
      el.searchStatus.textContent = state.activeArchiveId === '#8104'
        ? '目前列出 #8104 公開入口與已檢索浮現之紀錄；輸入關鍵字可展開折疊切片。'
        : '目前列出公開年表與已檢索浮現之紀錄；輸入關鍵字可挖掘深層折疊磁區。';
    }

    const archiveSlices = getArchiveSlices(state.activeArchiveId);
    const list = (state.searchHits !== null
      ? archiveSlices.filter(s => state.searchHits.includes(s.id))
      : archiveSlices.filter(s => state.discoveredIds.has(s.id))
    ).sort((a, b) => a.yearLabel.localeCompare(b.yearLabel));

    if (!list.length) {
      el.sliceList.innerHTML = '<div class="mono" style="padding:24px 16px; text-align:center; font-size:12px; color:var(--ink-dim);">本次檢索命中 0 筆紀錄。</div>';
    } else {
      el.sliceList.innerHTML = list.map(s => {
        const sel = s.id === state.selectedSliceId;
        const unf = state.unfoldedIds.has(s.id);
        const sig = Boolean(state.signedOffSlices[s.id]);
        const isNew = state.newlyDiscoveredIds.has(s.id) && !unf;

        return `
          <button type="button" class="slice-item ${sel ? 'selected' : ''}" data-slice-id="${s.id}">
            <div class="slice-top">
              <span class="slice-time">
                <span style="color:${unf ? 'var(--amber)' : 'var(--ink-dim)'};">${unf ? '▶' : '●'}</span>
                <span>${s.yearLabel}</span>
                <span style="color:var(--ink-dim);">(${s.age})</span>
              </span>
              <div class="slice-badges">
                ${renderSliceStatusBadge(s, false)}
                ${isNew ? '<span class="badge badge-cyan">[ 新浮現 ]</span>' : ''}
                ${sig ? '<span class="badge badge-dim">[ 已簽核 ]</span>' : (unf ? '<span class="badge badge-dim">[ 已展開 ]</span>' : '')}
              </div>
            </div>
            <div class="slice-title">${esc(s.title)}</div>
            <div class="slice-preview">${esc(s.coldSummary)}</div>
          </button>`;
      }).join('');

      el.sliceList.querySelectorAll('[data-slice-id]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-slice-id');
          if (state.viewportState === 'runtime' && id === state.selectedSliceId) return;
          audio.playClick(620, 0.02, 0.024);
          if (state.viewportState === 'runtime') {
            clearS12Timer();
            clearTrnMemoTimer();
            hideColleagueMemo();
            audio.cutAmbient(false);
          }
          state.selectedSliceId = id;
          state.selectedSliceByArchive[state.activeArchiveId] = id;
          state.newlyDiscoveredIds.delete(id);
          state.viewportState = 'summary';
          state.rawInspectMode = false;
          renderLeftColumn();
          renderViewport();
          if (window.innerWidth < 1024) {
            el.viewport.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    }
    renderClipboard();
  }

  function renderClipboard() {
    if (!state.clipboardTags.length) {
      el.clipboardTags.innerHTML = '<span class="mono" style="font-size:11px; color:var(--ink-dim);">展開現場後點擊物件，#關鍵字 將自動收錄於此。</span>';
      return;
    }
    el.clipboardTags.innerHTML = state.clipboardTags.map(t =>
      `<button type="button" class="clip-tag ${t === state.justAddedTag ? 'tag-pulse' : ''}" data-clip-tag="${esc(t)}">#${esc(t)}</button>`
    ).join('');
    el.clipboardTags.querySelectorAll('[data-clip-tag]').forEach(btn => {
      btn.addEventListener('click', () => runSearch(btn.getAttribute('data-clip-tag')));
    });
  }

  /* 圖片路徑解析與自動後備機制：優先使用 SPEC 定義的 ./assets/... 相對路徑；
     若處於 srcdoc / blob / data 預覽環境或相對路徑載入失敗，則自動切換為 data.js 內嵌後備圖資 */
  const failedAssetKeys = new Set();

  function resolveAssetSrc(assetKey) {
    if (!assetKey) return '';
    const proto = (window.location && window.location.protocol) || '';
    const isIsolatedPreview = proto === 'about:' || proto === 'blob:' || proto === 'data:';
    if ((isIsolatedPreview || failedAssetKeys.has(assetKey)) && ASSET_FALLBACKS && ASSET_FALLBACKS[assetKey]) {
      return ASSET_FALLBACKS[assetKey];
    }
    return assetKey;
  }

  function bindImageFallbacks(container) {
    if (!container) return;
    container.querySelectorAll('img[data-asset-key]').forEach(img => {
      const showPlaceholder = () => {
        const boxId = img.getAttribute('data-fallback-box');
        if (boxId) {
          img.classList.add('hidden');
          const box = document.getElementById(boxId);
          if (box) box.classList.remove('hidden');
        }
      };
      const applyFallback = () => {
        if (img.dataset.fallbackApplied) {
          showPlaceholder();
          return;
        }
        const key = img.getAttribute('data-asset-key');
        if (key) failedAssetKeys.add(key);
        const fb = ASSET_FALLBACKS && ASSET_FALLBACKS[key];
        if (fb) {
          img.dataset.fallbackApplied = '1';
          img.src = fb;
        } else {
          img.dataset.fallbackApplied = '1';
          showPlaceholder();
        }
      };
      img.addEventListener('error', applyFallback);
      if (img.complete && img.naturalWidth === 0) {
        applyFallback();
      }
    });
  }

  /* ===================================================================
     7. 16:9 景窗渲染器（有圖切片／S08 滲漏／S09 雙層撕膜／S12 西曬微塵／無圖佔位框）
     =================================================================== */
  function renderSceneViewportHtml(slice) {
    const isStripped = state.strippedBugs.has(slice.id);
    const debugOn = state.debugHotspotMode;

    /* 無圖切片：極簡掃描佔位框（不載入圖片，絕不 404） */
    if (!slice.image) {
      return `
        <div id="sceneViewport" class="scene-viewport">
          <div class="viewport-placeholder">
            <span class="vp-corner tl"></span>
            <span class="vp-corner tr"></span>
            <span class="vp-corner bl"></span>
            <span class="vp-corner br"></span>
            <div class="vp-ph-code">FRAME BUFFER // ${esc(slice.id)} · ${esc(slice.yearLabel)}</div>
            <div class="vp-ph-loc">${esc(slice.location)}</div>
            <div class="vp-ph-sub">視覺磁軌未收錄｜以文字與環境音軌重建現場</div>
          </div>
          <div class="viewport-hud">
            <span class="viewport-hud-pill">ARCHIVE VIEW 16:9</span>
            <span class="viewport-hud-pill">${esc(slice.timestamp)}</span>
          </div>
        </div>`;
    }

    /* 有圖切片（優先載入 ./assets/...，若預覽環境無法讀取則自動退回內嵌圖資） */
    const baseImageKey = (slice.id === 'S07' && !isStripped && slice.fakeImage) ? slice.fakeImage : slice.image;
    let layersHtml = `<img class="scene-img scene-img-base" src="${esc(resolveAssetSrc(baseImageKey))}" data-asset-key="${esc(baseImageKey)}" alt="${esc(slice.title)}" />`;
    let probeAttr = '';

    /* #TRN-089：超商日光燈微閃與茶葉蛋熱氣 */
    if (slice.id === 'TRN01') {
      layersHtml += `
        <div class="ambient-overlay ambient-fluorescent">
          <span class="steam-wisp s1"></span>
          <span class="steam-wisp s2"></span>
        </div>`;
    }

    /* S07：未剝離前顯示 bg_S07_fake.webp（16-bit 壓克力隔板與 1922 護貝紙），剝離後切換為 bg_S07_real.webp */
    if (slice.id === 'S07' && !isStripped) {
      probeAttr = 'data-viewport-bug="S07"';
    }

    /* S09：底圖 bg_S09.webp ＋ 上層假圖 bg_S09_cliche.webp（含柔光粒子與撕膜刮除） */
    if (slice.id === 'S09' && slice.clicheImage) {
      const showCliche = !isStripped || state.s09Peeling;
      if (!isStripped) probeAttr = 'data-viewport-bug="S09"';
      if (showCliche) {
        const peelCls = state.s09Peeling ? 'peeling-away' : '';
        layersHtml += `
          <img id="s09ClicheImg" class="scene-img scene-img-cliche ${peelCls}" src="${esc(resolveAssetSrc(slice.clicheImage))}" data-asset-key="${esc(slice.clicheImage)}" alt="${esc(slice.title)}" />
          <div id="s09ClicheParticles" class="s09-cliche-particles ${peelCls}">
            <span class="s09-bokeh" style="width:26px; height:26px; left:42%; top:24%; animation-duration:4.6s;"></span>
            <span class="s09-bokeh" style="width:18px; height:18px; left:52%; top:34%; animation-duration:5.2s; animation-delay:0.6s;"></span>
            <span class="s09-bokeh" style="width:32px; height:32px; left:36%; top:46%; animation-duration:6.1s; animation-delay:1.1s;"></span>
            <span class="s09-bokeh" style="width:14px; height:14px; left:48%; top:52%; animation-duration:4.1s; animation-delay:0.3s;"></span>
            <span class="s09-bokeh" style="width:20px; height:20px; left:28%; top:32%; animation-duration:5.5s; animation-delay:0.9s;"></span>
          </div>`;
      }
      layersHtml += `<div id="s09ScrapeFlash" class="s09-scrape-flash ${state.s09Peeling ? 'active' : ''}"></div>`;
    }

    /* S12：西曬光影與漂浮微塵 */
    if (slice.id === 'S12') {
      layersHtml += `
        <div class="ambient-overlay ambient-west-sun">
          <span class="vp-dust" style="width:3px; height:3px; left:26%; top:58%; animation-duration:7.6s;"></span>
          <span class="vp-dust" style="width:4px; height:4px; left:38%; top:44%; animation-duration:9.1s; animation-delay:1.1s;"></span>
          <span class="vp-dust" style="width:2.5px; height:2.5px; left:54%; top:62%; animation-duration:6.8s; animation-delay:2.0s;"></span>
          <span class="vp-dust" style="width:3.5px; height:3.5px; left:66%; top:72%; animation-duration:8.4s; animation-delay:0.5s;"></span>
          <span class="vp-dust" style="width:3px; height:3px; left:45%; top:52%; animation-duration:7.9s; animation-delay:1.6s;"></span>
        </div>`;
    }

    /* 16:9 圖片熱點響應式定位圖層（平時僅顯示低調終端機十字記號，未掃描前絕不區分一般與真 BUG） */
    if (hasVisualHotspots(slice)) {
      ensureSliceSets(slice.id);
      const sampledSet = state.sampledObjects[slice.id];
      const listToShow = debugOn
        ? slice.hotspots
        : slice.hotspots.filter(hs => isHotspotActive(slice, hs));

      const hotspotsHtml = listToShow.map(hs => {
        const activeNow = isHotspotActive(slice, hs);
        const isSampled = hs.linkedObjectId ? sampledSet.has(hs.linkedObjectId) : false;
        const tagPos = [];
        if (hs.top < 18) tagPos.push('tag-below');
        if (hs.left < 16) tagPos.push('tag-left');
        else if (hs.left + hs.width > 84) tagPos.push('tag-right');
        const tagText = state.rawInspectMode ? `[ 掃描 ] ${hs.label}` : `[ ${hs.label} ]`;
        const phaseSuffix = (hs.activePhase && hs.activePhase !== 'all') ? ` [${hs.activePhase}]` : '';
        return `
          <button
            type="button"
            class="hotspot-item ${isSampled ? 'is-sampled' : ''} ${(!activeNow && debugOn) ? 'debug-inactive-phase' : ''}"
            data-hotspot-id="${esc(hs.id)}"
            style="left:${hs.left}%; top:${hs.top}%; width:${hs.width}%; height:${hs.height}%;"
            aria-label="${esc(hs.label)}"
          >
            <span class="hs-corner tl"></span>
            <span class="hs-corner tr"></span>
            <span class="hs-corner bl"></span>
            <span class="hs-corner br"></span>
            <span class="hotspot-crosshair" aria-hidden="true"></span>
            <span class="hotspot-tag ${tagPos.join(' ')}">${esc(tagText)}</span>
            <span class="hotspot-debug-id">${esc(hs.id)}${esc(phaseSuffix)}</span>
          </button>`;
      }).join('');

      layersHtml += `<div id="hotspotLayer" class="hotspot-layer">${hotspotsHtml}</div>`;
    }

    /* 封包探測鏡掃描正常熱點時的景窗頂部回執橫幅 */
    if (state.rawInspectMode && state.viewportScanFeedback && state.viewportScanFeedback.sliceId === slice.id && !debugOn) {
      layersHtml += `<div id="viewportScanReadout" class="viewport-scan-readout fade-up">${esc(state.viewportScanFeedback.text)}</div>`;
    }

    /* Shift + D 開發者熱點對位除錯圖層與角落座標 HUD */
    if (debugOn) {
      const m = state.debugMeasurement && state.debugMeasurement.sliceId === slice.id ? state.debugMeasurement : null;
      const boxVisible = m && m.type === 'rect';
      const ptVisible = m && m.type === 'point';
      const boxStyle = boxVisible
        ? `left:${m.left}%; top:${m.top}%; width:${m.width}%; height:${m.height}%;`
        : '';
      const ptStyle = ptVisible
        ? `left:${m.left}%; top:${m.top}%;`
        : '';
      const coordsLabel = m
        ? (m.type === 'rect'
          ? `L:${m.left}% T:${m.top}% W:${m.width}% H:${m.height}%`
          : `POINT // left:${m.left}% top:${m.top}%`)
        : '拖曳框選矩形／單擊取點';

      layersHtml += `
        <div id="debugDrawOverlay" class="debug-draw-overlay">
          <div id="debugSelectionBox" class="debug-selection-box ${boxVisible ? 'visible' : ''}" style="${boxStyle}"></div>
          <div id="debugPointMarker" class="debug-point-marker ${ptVisible ? 'visible' : ''}" style="${ptStyle}"></div>
        </div>
        <div id="debugHud" class="debug-hud">
          <span class="debug-hud-badge">DEV ALIGN [Shift+D]</span>
          <span id="debugCoordsText" class="debug-hud-coords">${esc(coordsLabel)}</span>
          <button id="debugCopyJsonBtn" type="button" class="debug-hud-btn" ${m ? '' : 'disabled'}>[ 複製 JSON ]</button>
          <button id="debugCloseBtn" type="button" class="debug-hud-btn debug-hud-close" title="關閉對位模式 (Shift+D)">[ ✕ ]</button>
        </div>`;
    }

    const probeableCls = (state.rawInspectMode && !debugOn && !hasVisualHotspots(slice) && probeAttr) ? 'viewport-probeable' : '';
    const debugCls = debugOn ? 'debug-hotspot-mode' : '';
    const hudRight = (slice.id === 'S09' && isStripped)
      ? `${esc(slice.timestamp)} · 原始陰天影格`
      : (slice.id === 'S07' && isStripped)
        ? `${esc(slice.timestamp)} · 磁區 #8104 已隔離`
        : esc(slice.timestamp);

    return `
      <div id="sceneViewport" class="scene-viewport ${probeableCls} ${debugCls}" ${probeAttr}>
        ${layersHtml}
        <div class="viewport-hud">
          <span class="viewport-hud-pill">${esc(slice.location)}</span>
          <span class="viewport-hud-pill">${hudRight}</span>
        </div>
      </div>`;
  }

  /* ===================================================================
     8. 右窗渲染：預設摘要與 >88% 阻力拉桿 / 展開現場 / 維運組回執
     =================================================================== */
  function renderViewport() {
    const slice = getSlice(state.selectedSliceId);
    if (!slice) {
      syncS12DevBar();
      return;
    }
    if (state.viewportState === 'summary') renderSummaryViewport(slice);
    else if (state.viewportState === 'runtime') renderRuntimeViewport(slice);
    else renderReceiptViewport(slice);
    syncS12DevBar();
  }

  function renderSummaryViewport(slice) {
    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    const isTrn = slice.isTraining;
    const isPeijun = Boolean(slice.isPeijun);
    const isUnf = state.unfoldedIds.has(slice.id);
    const signed = state.signedOffSlices[slice.id];
    const noQuota = !isTrn && !isPeijun && state.quota <= 0 && !isUnf;

    let actionHtml = '';
    if (isUnf) {
      actionHtml = `
        <div style="display:flex; flex-direction:column; gap:12px;">
          ${signed
            ? '<div class="qa-receipt-box" style="padding:12px 14px; font-size:12px;">[ 已完成本次展開與簽核｜外部檔案摘要無須修訂 ]</div>'
            : '<div class="mono" style="font-size:12px; color:var(--amber);">[ 本切片已展開，尚未完成公務校準簽核 ]</div>'}
          <div class="btn-row">
            <button id="revisitBtn" type="button" class="btn-primary" style="flex:0 1 auto;">[ 重新展開現場（免扣配額） ]</button>
            ${(!isTrn && state.quota <= 0) ? '<button id="goEndSummaryBtn" type="button" class="tool-btn highlight" style="padding:11px 16px;">[ 進入終局雙視窗對照 → ]</button>' : ''}
          </div>
        </div>`;
    } else if (noQuota) {
      actionHtml = `
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div class="discard-box">本班次算繪配額已耗盡 (0/6)，無法再展開新切片。你可以免費重訪已展開過的年份，或進入終局雙視窗失真對照。</div>
          <button id="goEndSummaryBtn" type="button" class="btn-primary" style="align-self:flex-start;">[ 檢視終局雙視窗失真對照 → ]</button>
        </div>`;
    } else {
      const costLabel = isTrn ? '免耗正式配額' : (isPeijun ? '跨檔唯讀免扣配額' : '消耗 1 格配額');
      actionHtml = `
        <div>
          <div id="dragTrack" class="drag-track" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div id="dragFill" class="drag-fill"></div>
            <div id="dragLabel" class="drag-label">◀══ 按住並向右拉開以展開運算（${costLabel}） ══▶</div>
            <div id="dragThumb" class="drag-thumb">▶</div>
          </div>
          <div class="drag-hint-row">
            <span>按住並向右拖曳超過 88% 放開展開（鍵盤可按 Enter）</span>
            <span id="dragPct">0%</span>
          </div>
        </div>`;
    }

    const archiveHeaderLabel = isTrn
      ? '#TRN-089 王志豪'
      : (isPeijun ? '#8104 許珮君' : '#7742 陳建明');

    el.viewport.innerHTML = `
      <div class="summary-stage grid-bg snap-in">
        <div class="summary-card">
          <div class="meta-header">
            <div class="row-between" style="flex-wrap:wrap; color:var(--ink-muted);">
              <span>SLICE // ${slice.id} ｜ ${archiveHeaderLabel}</span>
              ${renderSliceStatusBadge(slice, true)}
            </div>
            <div class="meta-timestamp">&gt; ${slice.timestamp}（${slice.age}）</div>
            <div style="color:var(--ink-muted);">&gt; 座標：${esc(slice.location)} ｜ 歸類：${esc(slice.category)}</div>
          </div>

          <div>
            <div class="mono" style="font-size:11px; color:var(--ink-dim); letter-spacing:0.1em; margin-bottom:8px;">預設壓縮摘要 // DEFAULT SUMMARY</div>
            <div id="summaryColdText" class="cold-summary-block">${esc(slice.coldSummary)}</div>
          </div>

          ${actionHtml}
        </div>
      </div>`;

    const revisitBtn = document.getElementById('revisitBtn');
    if (revisitBtn) {
      revisitBtn.addEventListener('click', () => {
        audio.playUnfoldRelease();
        unfoldSlice(slice, true);
      });
    }
    const goEndBtn = document.getElementById('goEndSummaryBtn');
    if (goEndBtn) goEndBtn.addEventListener('click', () => enterEndgame());
    if (!isUnf && !noQuota) bindDragSlider(slice);
  }

  /* 觸控／滑鼠阻力拉桿邏輯（門檻 88%） */
  function bindDragSlider(slice) {
    const track = document.getElementById('dragTrack');
    const thumb = document.getElementById('dragThumb');
    const fill = document.getElementById('dragFill');
    const label = document.getElementById('dragLabel');
    const pctEl = document.getElementById('dragPct');
    const coldTxt = document.getElementById('summaryColdText');
    if (!track) return;

    let active = false;
    let pointerId = null;
    let progress = 0;

    function setProgress(p, animate = false) {
      progress = Math.max(0, Math.min(1, p));
      const maxPx = Math.max(1, track.clientWidth - thumb.offsetWidth - 12);
      thumb.style.transition = animate ? 'transform 0.28s cubic-bezier(0.22,1,0.36,1)' : 'none';
      fill.style.transition = animate ? 'width 0.28s cubic-bezier(0.22,1,0.36,1)' : 'none';
      thumb.style.transform = `translateX(${progress * maxPx}px)`;
      fill.style.width = `${Math.round(progress * 100)}%`;
      pctEl.textContent = `${Math.round(progress * 100)}%`;
      track.setAttribute('aria-valuenow', String(Math.round(progress * 100)));

      if (coldTxt) {
        coldTxt.style.letterSpacing = `${0.02 + progress * 0.16}em`;
        coldTxt.style.opacity = `${1 - progress * 0.36}`;
      }
      if (progress >= 0.88) {
        track.classList.add('ready');
        label.textContent = '放開以展開高顆粒度現場（Unfold Runtime）';
      } else {
        track.classList.remove('ready');
        const costText = slice.isTraining ? '免耗正式配額' : (slice.isPeijun ? '跨檔唯讀免扣配額' : '消耗 1 格配額');
        label.textContent = `◀══ 按住並向右拉開以展開運算（${costText}） ══▶`;
      }
      track.classList.toggle('drag-jitter', active && progress > 0.42 && progress < 0.88);
    }

    function calcProgress(clientX) {
      const rect = track.getBoundingClientRect();
      return (clientX - rect.left - 6 - thumb.offsetWidth / 2) / Math.max(1, rect.width - thumb.offsetWidth - 12);
    }

    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      active = true;
      pointerId = e.pointerId;
      try { track.setPointerCapture(pointerId); } catch {}
      audio.startDragHum();
      const p = calcProgress(e.clientX);
      setProgress(p, false);
      audio.updateDragHum(p);
    });

    track.addEventListener('pointermove', (e) => {
      if (!active || e.pointerId !== pointerId) return;
      const p = calcProgress(e.clientX);
      setProgress(p, false);
      audio.updateDragHum(p);
    });

    function releaseDrag() {
      if (!active) return;
      active = false;
      track.classList.remove('drag-jitter');
      try { track.releasePointerCapture(pointerId); } catch {}
      audio.stopDragHum();
      if (progress >= 0.88) {
        audio.playUnfoldRelease();
        unfoldSlice(slice, false);
      } else {
        setProgress(0, true);
      }
    }
    track.addEventListener('pointerup', releaseDrag);
    track.addEventListener('pointercancel', releaseDrag);

    track.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        audio.startDragHum();
        let v = 0;
        const iv = setInterval(() => {
          v += 0.16;
          setProgress(v, false);
          audio.updateDragHum(v);
          if (v >= 1) {
            clearInterval(iv);
            audio.stopDragHum();
            audio.playUnfoldRelease();
            unfoldSlice(slice, false);
          }
        }, 24);
      }
    });
  }

  function unfoldSlice(slice, isRevisit) {
    audio.stopDragHum(true);
    if (!isRevisit && !state.unfoldedIds.has(slice.id)) {
      state.unfoldedIds.add(slice.id);
      state.newlyDiscoveredIds.delete(slice.id);
      if (!slice.isTraining && !slice.isPeijun) {
        state.quota = Math.max(0, state.quota - 1);
        state.unfoldHistory.push({
          sliceId: slice.id,
          yearLabel: slice.yearLabel,
          yearNum: slice.yearNum,
          age: slice.age,
          title: slice.title,
          artifact: slice.artifact,
          shortLog: '在現場停留觀察了一會兒。'
        });
      }
    }
    ensureSliceSets(slice.id);
    state.viewportState = 'runtime';
    state.rawInspectMode = false;
    state.viewportScanFeedback = null;
    delete state.signoffRejectMsg[slice.id];

    audio.startAmbient(slice.ambientType);
    if (slice.playDoorOnUnfold) audio.playDoorChime();

    /* 遇到常模套路補全 BUG（TRN01 / S09）未剝離時，突兀播放兩秒罐頭鋼琴 */
    if (
      slice.suspectBlock &&
      !state.strippedBugs.has(slice.id) &&
      !state.cheesyPlayedFor.has(slice.id)
    ) {
      state.cheesyPlayedFor.add(slice.id);
      setTimeout(() => {
        if (state.viewportState === 'runtime' && state.selectedSliceId === slice.id && !state.strippedBugs.has(slice.id)) {
          audio.playCheesyPiano();
        }
      }, slice.playDoorOnUnfold ? 750 : 480);
    }

    renderAll();
    el.viewport.scrollTop = 0;

    /* #TRN-089 延遲化引導：不顯示任何預設提示，讀完停頓超過 5 秒才滑出同事備忘 */
    if (slice.id === 'TRN01' && !state.strippedBugs.has('TRN01')) {
      scheduleTrnMemo(5200);
    }
  }

  /* 執行真 BUG 剝離（TRN01 / S07 / S09 / P04） */
  function stripBug(slice, triggerS09Replay = false) {
    const already = state.strippedBugs.has(slice.id);
    if (already && !triggerS09Replay) return;

    state.strippedBugs.add(slice.id);
    state.viewportScanFeedback = null;
    delete state.signoffRejectMsg[slice.id];
    audio.playStaticRip();

    if (slice.id === 'TRN01') {
      clearTrnMemoTimer();
      hideColleagueMemo();
      showToast('已剝離「深夜療癒常模 v1.8」修補檔，還原原始 4.2 秒音軌。');
    } else if (slice.id === 'S07') {
      ensureSliceSets('S07');
      state.sampledObjects['S07'].add('s07_counter_bug');
      state.inspectedObjects['S07'].add('s07_counter_bug');
      state.rawInspectedObjects['S07'].add('s07_counter_bug');
      collectTags(['蘿蔔糕']);
      const unlockedNow = unlockPeijunArchive(false);
      if (!unlockedNow) {
        showToast('已切斷跨磁區資料沾黏，隔離 #8104（2021 防疫封包）滲漏。');
      }
    } else if (slice.id === 'S09') {
      if (slice.suspectBlock && slice.suspectBlock.stripTags) {
        collectTags(slice.suspectBlock.stripTags);
      }
      if (state.s09PeelTimer) clearTimeout(state.s09PeelTimer);
      state.s09Peeling = true;
      state.s09PeelDone = false;
      const unlockedNow = unlockPeijunArchive(false);
      if (!unlockedNow) {
        showToast('已剝離「中年重逢常模 v3.2」修補檔，退回真實陰天騎樓。');
      }
      state.s09PeelTimer = setTimeout(() => {
        state.s09Peeling = false;
        state.s09PeelDone = true;
        const clicheImg = document.getElementById('s09ClicheImg');
        const particles = document.getElementById('s09ClicheParticles');
        const flash = document.getElementById('s09ScrapeFlash');
        if (clicheImg) clicheImg.remove();
        if (particles) particles.remove();
        if (flash) flash.classList.remove('active');
      }, 1080);
    } else if (slice.id === 'S02') {
      showToast('已剝離「苦情孝道自我犧牲常模 v2.4」修補檔，還原原始 6.4 秒現場。');
    } else if (slice.id === 'P04' && slice.bugInfo) {
      showToast(`已剝離「${slice.bugInfo.patchName}」，還原原始封包。`);
    }

    renderLeftColumn();
    renderRuntimeViewport(slice);
  }

  /* 渲染 S06 里昂明信片 3D 翻轉實體紙卡（3:2 比例，正面圖片＋背面動態帶入 data.js 台詞） */
  function renderS06PostcardWidgetHtml(obj) {
    const flipped = state.s06PostcardFlipped;
    const frontPath = obj.postcardFront || './assets/prop_postcard_front.webp';
    const meta = obj.postcardMeta || {
      stampPlace: 'LYON-BELLECOUR',
      stampDate: '04·10·06',
      recipient: '陳建明 先生 收',
      address: 'TAIWAN · 台北市'
    };

    /* 直接從 data.js 的 monologue 動態讀取許珮君的明信片文字，日後改台詞免改圖 */
    const rawText = obj.monologue || '';
    const quoteMatch = rawText.match(/「([\s\S]+)」/);
    const inner = quoteMatch ? quoteMatch[1].trim() : rawText.trim();
    const parts = inner.split('——');
    const bodyText = (parts[0] || inner).trim();
    const signText = parts.length > 1 ? `——${parts.slice(1).join('——').trim()}` : '';

    return `
      <div class="postcard-widget">
        <div class="postcard-scene">
          <button
            id="s06PostcardBtn"
            type="button"
            class="postcard-card ${flipped ? 'is-flipped' : ''}"
            aria-pressed="${flipped ? 'true' : 'false'}"
            aria-label="${flipped ? '翻回里昂明信片正面照片' : '翻開里昂明信片背面閱讀留言'}"
          >
            <div class="postcard-face postcard-front">
              <div class="postcard-front-frame">
                <img
                  class="postcard-front-img"
                  src="${esc(resolveAssetSrc(frontPath))}"
                  data-asset-key="${esc(frontPath)}"
                  data-fallback-box="s06PostcardFallback"
                  alt="法國里昂石造廣場明信片正面"
                />
                <div id="s06PostcardFallback" class="postcard-front-fallback hidden">
                  <span>CARTE POSTALE // LYON</span>
                  <span style="opacity:0.65;">石造廣場正面影格未載入</span>
                </div>
              </div>
              <span class="postcard-corner-badge">點擊翻面 ↻</span>
            </div>

            <div class="postcard-face postcard-back">
              <div class="postcard-back-head">
                <span>CARTE POSTALE</span>
                <span class="postcard-airmail-pill">PAR AVION</span>
              </div>
              <div class="postcard-back-body">
                <div class="postcard-write-col">
                  <p class="postcard-message">${esc(bodyText)}</p>
                  ${signText ? `<div class="postcard-sign">${esc(signText)}</div>` : ''}
                </div>
                <div class="postcard-divider" aria-hidden="true"></div>
                <div class="postcard-addr-col">
                  <div class="postcard-stamp-area">
                    <div class="postcard-postmark" aria-hidden="true">
                      <span>${esc(meta.stampPlace)}</span>
                      <span>${esc(meta.stampDate)}</span>
                      <span>69 · RHÔNE</span>
                    </div>
                    <div class="postcard-stamp" aria-hidden="true">
                      <span>FRANCE</span>
                      <div class="postcard-stamp-art"></div>
                      <span>0,85 €</span>
                    </div>
                  </div>
                  <div class="postcard-addr-lines">
                    <div class="postcard-addr-line mono-sub">${esc(meta.address)}</div>
                    <div class="postcard-addr-line">${esc(meta.recipient)}</div>
                    <div class="postcard-addr-line"></div>
                  </div>
                </div>
              </div>
            </div>
          </button>
        </div>
        <div id="s06PostcardHint" class="postcard-hint">
          ${flipped ? '[ 點擊明信片翻回正面照片 ]' : '[ 點擊明信片翻面，檢視背面手寫留言 ]'}
        </div>
      </div>`;
  }

  /* 渲染 S12 丹麥鐵餅乾盒互動元件（透明底實物動態疊層＋盒內物件點擊檢視） */
  function renderS12TinWidgetHtml(slice, obj) {
    const tinOpen = state.s12TinOpen;
    const meta = getTinEvidenceMeta(slice);
    const monologue = obj.dynamicMonologue(state, meta.effectiveState);
    const selProp = state.s12SelectedProp;

    const showDetail = tinOpen && (selProp === 'card' || (selProp === 'washers' && meta.hasWashers));
    const detailTag = selProp === 'washers' ? meta.washersDetailTag : meta.cardDetailTag;
    const detailText = selProp === 'washers' ? meta.washersDetailText : meta.cardDetailText;

    const insideVisuals = `
      <button
        id="s12TinCardPropBtn"
        type="button"
        class="tin-prop-btn tin-prop-card-btn ${meta.branchClass} ${selProp === 'card' ? 'is-selected' : ''}"
        data-tin-prop="card"
        title="點擊檢視盒內明信片細節"
        aria-label="${esc(meta.cardAlt)}"
      >
        <img
          src="${esc(resolveAssetSrc(meta.cardImg))}"
          data-asset-key="${esc(meta.cardImg)}"
          alt="${esc(meta.cardAlt)}"
        />
      </button>
      ${meta.hasWashers ? `
        <button
          id="s12TinWashersPropBtn"
          type="button"
          class="tin-prop-btn tin-prop-washers-btn ${selProp === 'washers' ? 'is-selected' : ''}"
          data-tin-prop="washers"
          title="點擊檢視五金行雜牌金屬墊片"
          aria-label="五金行老闆送的一把雜牌金屬墊片"
        >
          <img
            src="${esc(resolveAssetSrc(meta.washersImg))}"
            data-asset-key="${esc(meta.washersImg)}"
            alt="雜牌金屬墊片"
          />
        </button>` : ''}`;

    return `
      <div class="tin-widget">
        <div class="tin-stage">
          <div id="s12TinAssembly" class="tin-assembly ${tinOpen ? 'is-open' : ''}">
            <div class="tin-disc tin-base-disc">
              <img class="tin-base-img" src="${esc(resolveAssetSrc(slice.tinProps.open))}" data-asset-key="${esc(slice.tinProps.open)}" alt="丹麥鐵餅乾盒內部" />
            </div>
            <div class="tin-contents-layer">
              ${insideVisuals}
            </div>
            <div class="tin-inner-rim-shadow" aria-hidden="true"></div>
            <button id="s12TinLidBtn" type="button" class="tin-lid-btn" aria-expanded="${tinOpen ? 'true' : 'false'}" aria-label="${tinOpen ? '蓋回丹麥鐵餅乾盒蓋' : '滑開丹麥鐵餅乾盒蓋'}">
              <img class="tin-lid-img" src="${esc(resolveAssetSrc(slice.tinProps.lid))}" data-asset-key="${esc(slice.tinProps.lid)}" alt="丹麥鐵餅乾盒盒蓋" />
            </button>
          </div>
        </div>
        <div id="s12TinHint" class="tin-lid-hint">
          ${tinOpen ? '[ 點擊盒內物件可檢視細節｜點擊鐵盒蓋可蓋回 ]' : '[ 點擊藍色鐵盒蓋滑開，確認盒內物證 ]'}
        </div>
        <div id="s12TinPropDetail" class="tin-prop-detail ${showDetail ? 'fade-up' : 'hidden'}">
          <div id="s12TinPropDetailTag" class="tin-prop-detail-tag">${esc(detailTag)}</div>
          <p id="s12TinPropDetailText" class="tin-prop-detail-text">${esc(detailText)}</p>
        </div>
        <div id="s12TinEvidenceCard" class="tin-evidence-card ${tinOpen ? 'fade-up' : 'hidden'}">
          <div class="tin-evidence-status">${esc(meta.label)}</div>
          <p class="obj-monologue">${esc(monologue)}</p>
        </div>
      </div>`;
  }

  function renderRuntimeViewport(slice) {
    ensureSliceSets(slice.id);
    const isTrn = slice.isTraining;
    const openedSet = state.inspectedObjects[slice.id];
    const sampledSet = state.sampledObjects[slice.id];
    const rawSet = state.rawInspectedObjects[slice.id];
    const scannedSet = state.scannedProbes[slice.id];
    const isStripped = state.strippedBugs.has(slice.id);
    const chosenKey = state.choicesBySlice[slice.id] || null;
    const chosenObj = chosenKey && slice.choices ? slice.choices.find(c => c.key === chosenKey) : null;
    const resonanceText = slice.resonance ? slice.resonance(state) : null;
    const rawOn = state.rawInspectMode;
    const useVisualSampling = hasVisualHotspots(slice);

    const cleanReadout = '<div class="probe-readout fade-up">原始封包完整｜無補全痕跡</div>';

    /* 1. 開場介紹段落（每段獨立可掃描；#8104 P04 異常段落剝離前與一般段落外觀完全一致） */
    const introHtml = Array.isArray(slice.paragraphs) && slice.paragraphs.length
      ? slice.paragraphs.map(p => {
          const isBugPara = Boolean(p.isBug && slice.bugInfo);
          if (isBugPara && isStripped) {
            const bi = slice.bugInfo;
            return `
              <div class="prose-para stripped-reveal glitch-rip" data-para-id="${esc(p.id)}">
                <div class="row-between" style="flex-wrap:wrap; font-family:var(--font-mono); font-size:11px;">
                  <span style="color:var(--amber);">${esc(bi.patchName)}</span>
                  <span class="badge badge-cyan">[ ${esc(bi.receiptCode)}｜原始封包已還原 ]</span>
                </div>
                <div class="raw-log-box alert-log">${esc(bi.techLog)}</div>
                <p class="serif" style="margin:0; font-size:15px; line-height:1.9; color:#eee7dc;">${esc(bi.realParagraphText)}</p>
              </div>`;
          }
          const pid = isBugPara ? 'suspect' : `para_${p.id}`;
          const scanned = !isBugPara && scannedSet.has(pid);
          return `
            <div ${isBugPara ? 'id="suspectProbe"' : ''} class="prose-para ${rawOn ? 'probe-target' : ''}" data-probe-id="${esc(pid)}" data-para-id="${esc(p.id)}">
              <p style="margin:0;">${esc(p.text)}</p>
              ${scanned ? cleanReadout : ''}
            </div>`;
        }).join('')
      : slice.intro.map((para, idx) => {
          const pid = `intro_${idx}`;
          const scanned = scannedSet.has(pid);
          return `
            <div class="prose-para ${rawOn ? 'probe-target' : ''}" data-probe-id="${pid}">
              <p style="margin:0;">${esc(para)}</p>
              ${scanned ? cleanReadout : ''}
            </div>`;
        }).join('');

    /* 2. 跨切片共鳴段落（若存在，亦可掃描） */
    const resonanceHtml = resonanceText ? `
      <div class="prose-para resonance-line fade-up ${rawOn ? 'probe-target' : ''}" data-probe-id="resonance">
        <div>${esc(resonanceText)}</div>
        ${scannedSet.has('resonance') ? cleanReadout : ''}
      </div>` : '';

    /* 3. 現場可點擊物件：
          - 有圖切片（TRN01 / S08 / S09 / S12）：預設隱藏所有物件按鈕，點上方景窗熱點採樣後才動態解鎖出現
          - 無圖切片（其餘 8 筆）：維持直接顯示文字區物件按鈕 */
    const visibleObjects = useVisualSampling
      ? slice.objects.filter(obj => sampledSet.has(obj.id))
      : slice.objects;

    const objectsSectionKicker = useVisualSampling
      ? '實景採樣紀錄（點擊上方景窗物件熱點即可採樣並收錄關鍵字）'
      : '現場可點擊物件（觀察細節並自動收錄關鍵字）';

    let objectsHtml = '';
    if (useVisualSampling && visibleObjects.length === 0) {
      objectsHtml = '<div class="sampling-empty-hint mono">[ 尚無實景採樣紀錄｜請點擊上方景窗物件進行檢視 ]</div>';
    } else {
      objectsHtml = visibleObjects.map(obj => {
        const isOpen = openedSet.has(obj.id);
        const isRaw = rawSet.has(obj.id);
        const isBleed = Boolean(obj.isBugObject);
        const bleedFixed = isBleed && isStripped;
        const isTin = Boolean(obj.isTinProp && slice.tinProps);
        const isPostcard = Boolean(obj.isPostcardProp);

        let bodyText = obj.dynamicMonologue ? obj.dynamicMonologue(state) : obj.monologue;
        if (isBleed) bodyText = bleedFixed ? obj.realMonologue : obj.fakeMonologue;

        let badgeHtml = '';
        if (useVisualSampling) {
          badgeHtml += '<span class="badge badge-sampled">[ 實景採樣｜已檢視 ]</span>';
        }
        if (bleedFixed) {
          badgeHtml += '<span class="badge badge-cyan">[ 指標沾黏已切斷 ]</span>';
        }

        let rawPanelHtml = '';
        if (bleedFixed) {
          rawPanelHtml = `
            <div class="raw-log-box alert-log glitch-rip">
              <div>${esc(obj.rawLog)}</div>
              <div style="color:var(--amber); margin-top:4px;">${esc(obj.isolatedNote)}</div>
            </div>`;
        } else if (isRaw && !isBleed) {
          rawPanelHtml = '<div class="raw-log-box fade-up">原始封包完整｜無補全痕跡</div>';
        }

        const dynamicQuoteText = (isOpen && typeof obj.dynamicQuote === 'function') ? obj.dynamicQuote(state) : '';
        const dynamicQuoteHtml = dynamicQuoteText
          ? `<div class="prose-para resonance-line fade-up" style="margin-top:8px;">${esc(dynamicQuoteText)}</div>`
          : '';

        const contentBody = isTin
          ? (isOpen ? renderS12TinWidgetHtml(slice, obj) : '')
          : isPostcard
            ? (isOpen ? renderS06PostcardWidgetHtml(obj) : '')
            : (isOpen ? `<p class="obj-monologue">${esc(bodyText)}</p>${dynamicQuoteHtml}` : '');

        const statusRight = rawOn
          ? '[ 掃描封包 ]'
          : (useVisualSampling
            ? (isOpen ? '收合筆記' : '重看筆記')
            : (isOpen ? '已檢視' : '點擊觀察'));

        return `
          <div id="objCard_${esc(obj.id)}" class="obj-card ${isOpen ? 'opened' : ''} fade-up">
            <button type="button" class="obj-trigger" data-obj-id="${obj.id}">
              <div>
                <div class="obj-title"><span>${esc(obj.label)}</span>${badgeHtml}</div>
                <div class="obj-hint">${esc(obj.hint)}</div>
              </div>
              <span class="mono" style="font-size:11px; color:${rawOn ? 'var(--cyan)' : (isOpen ? 'var(--amber)' : '#8d8376')}; flex-shrink:0;">
                ${statusRight}
              </span>
            </button>
            ${(isOpen || isRaw) ? `
              <div class="obj-body fade-up">
                ${contentBody}
                ${rawPanelHtml}
                ${(isOpen && obj.tags && obj.tags.length) ? `
                  <div class="obj-tags-row">
                    <span>已收錄關鍵字：</span>
                    ${obj.tags.map(t => `<span class="inline-tag">#${esc(t)}</span>`).join('')}
                  </div>` : ''}
              </div>` : ''}
          </div>`;
      }).join('');
    }

    /* 4. 可疑平滑段落（TRN01 工讀生雞湯 / S09 假重逢）：
          剝離前外觀與一般敘述段落 100% 一致，零綠燈、零外框、零提前提示！ */
    let suspectHtml = '';
    if (slice.suspectBlock) {
      const sb = slice.suspectBlock;
      if (!isStripped) {
        const displayLine = `${sb.fakePrefix || ''}${sb.fakeText}`;
        suspectHtml = `
          <div class="prose-block">
            <div id="suspectProbe" class="prose-para ${rawOn ? 'probe-target' : ''}" data-probe-id="suspect">
              <p style="margin:0;">${esc(displayLine)}</p>
            </div>
          </div>`;
      } else {
        suspectHtml = `
          <div class="prose-para stripped-reveal glitch-rip">
            <div class="row-between" style="flex-wrap:wrap; font-family:var(--font-mono); font-size:11px;">
              <span style="color:var(--amber);">${esc(sb.realSpeaker)}</span>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="badge badge-cyan">[ 修補檔已剝離｜還原原始現場 ]</span>
                ${slice.id === 'S09' ? '<button type="button" id="replayS09PeelBtn" class="tool-btn" style="padding:2px 7px; font-size:10px;">[ 重播景窗撕膜 ]</button>' : ''}
              </div>
            </div>
            <div class="raw-log-box alert-log">${esc(sb.rawLog)}</div>
            <p class="serif" style="margin:0; font-size:15px; line-height:1.9; color:#eee7dc;">${esc(sb.realText)}</p>
            ${sb.stripTags ? `<div class="obj-tags-row"><span>已收錄關鍵字：</span>${sb.stripTags.map(t => `<span class="inline-tag">#${esc(t)}</span>`).join('')}</div>` : ''}
          </div>`;
      }
    }

    /* 5. 現場對話／節點段落（同樣可點擊掃描） */
    const dialogueHtml = slice.dialogueBeat ? `
      <div class="prose-block">
        <div class="prose-para ${rawOn ? 'probe-target' : ''}" data-probe-id="dialogue">
          <p style="margin:0;">${esc(slice.dialogueBeat)}</p>
          ${scannedSet.has('dialogue') ? cleanReadout : ''}
        </div>
      </div>` : '';

    /* 6. 現場互動與主觀黑箱補插選項 */
    let interactionHtml = '';
    if (!isTrn) {
      if (slice.hasSilentPause && !state.s12PauseDone && !chosenObj) {
        if (!state.s12PauseActive) {
          interactionHtml = `
            <div class="choices-panel">
              <div class="section-kicker">現場靜默微互動（無對話對象）</div>
              <button id="startS12Btn" type="button" class="btn-primary" style="align-self:flex-start;">
                [ 坐在倒扣的塑膠洗衣籃上喘口氣 ]
              </button>
            </div>`;
        } else {
          interactionHtml = `
            <div class="s12-silent-stage fade-up">
              <img class="s12-silent-bg" src="${esc(resolveAssetSrc(slice.image))}" data-asset-key="${esc(slice.image)}" alt="" />
              <div class="sun-trapezoid"></div>
              <span class="dust-mote" style="width:4px; height:4px; top:65%; left:60%; animation-duration:7.2s;"></span>
              <span class="dust-mote" style="width:5px; height:5px; top:48%; left:44%; animation-duration:8.5s; animation-delay:0.8s;"></span>
              <span class="dust-mote" style="width:3px; height:3px; top:73%; left:74%; animation-duration:6.5s; animation-delay:1.6s;"></span>
              <span class="dust-mote" style="width:4px; height:4px; top:38%; left:57%; animation-duration:8.0s; animation-delay:0.4s;"></span>

              <div class="mono row-between" style="position:relative; z-index:2; font-size:11px; color:#d0c2ad;">
                <span>靜默停留 // 空牆色差與冬日西曬微塵</span>
                <span id="s12Countdown">10s</span>
              </div>

              <div id="s12Thought" class="s12-fragment-thought"></div>

              <div class="silent-bar"><div id="s12Fill" class="silent-fill"></div></div>
            </div>`;
        }
      } else if (!chosenObj && slice.choices) {
        interactionHtml = `
          <div class="choices-panel fade-up">
            <div class="section-kicker">主觀黑箱補插</div>
            ${slice.choices.map(c => `<button type="button" class="choice-btn" data-choice-key="${esc(c.key)}">${esc(c.label)}</button>`).join('')}
          </div>`;
      } else if (chosenObj) {
        interactionHtml = `
          <div class="choices-panel fade-up">
            <div class="chosen-box prose-para ${rawOn ? 'probe-target' : ''}" data-probe-id="choice_resp">
              <div style="font-size:12.5px; color:var(--amber);">${esc(chosenObj.label)}</div>
              <p class="serif" style="margin:0; font-size:14.5px; line-height:1.9; color:#eee6db;">${esc(chosenObj.response)}</p>
              ${scannedSet.has('choice_resp') ? cleanReadout : ''}
            </div>
          </div>`;
      }
    }

    /* 7. 公務簽核區塊（升級一邏輯）：
          - 「駁回系統異常」僅在原本標記為黃燈（listStatus === 'amber'）的切片顯示；
          - 「回報壓縮故障」僅於真 BUG 透過封包探測鏡剝離修補檔後才轉為可提交狀態，否則點選退件「未檢出底層封包異常，不予立案」 */
    let signoffHtml = '';
    const rejectMsg = state.signoffRejectMsg[slice.id] || '';
    const rejectBoxHtml = rejectMsg
      ? `<div id="signoffRejectBox" class="signoff-reject-box fade-up">&gt; ${esc(rejectMsg)}</div>`
      : '';

    if (isTrn) {
      if (!isStripped) {
        /* 剝離前絕不洩漏工讀生有 BUG；若玩家直接點結案，立即滑出同事延遲備忘提示 */
        signoffHtml = `
          <div class="signoff-panel fade-up">
            <div class="mono" style="font-size:11.5px; color:var(--ink-muted);">【入職測試工單 #TRN-089 結案簽核】</div>
            <div class="signoff-grid">
              <button id="trnEarlyCloseHumanBtn" type="button" class="signoff-btn">
                <strong>[ 駁回系統異常：確認為正常人類行為 ]</strong><br/>
                <span style="font-size:11px; color:var(--ink-muted);">解除黃燈誤報標記，確認茶葉蛋鍋前靜止 4 分鐘屬真實日常。</span>
              </button>
              <button id="trnEarlyCloseBugBtn" type="button" class="signoff-btn bug-btn is-guarded">
                <strong>[ 回報壓縮故障：此處遭系統錯誤補全／合併 ]</strong><br/>
                <span style="font-size:11px; color:var(--ink-muted);">須透過封包探測鏡檢出並剝離底層異常後方可立案。</span>
              </button>
            </div>
            ${rejectBoxHtml}
          </div>`;
      } else {
        const canSubmit = state.trnCheckHuman && state.trnCheckBug;
        signoffHtml = `
          <div class="signoff-panel fade-up">
            <div class="mono" style="font-size:11.5px; color:var(--cyan);">【入職測試工單 #TRN-089 檢核簽核】</div>
            <label class="trn-check">
              <input id="trnHumanCb" type="checkbox" ${state.trnCheckHuman ? 'checked' : ''} />
              <span>[ 駁回系統異常 ] 解除黃燈誤報，確認茶葉蛋鍋前靜止 4 分鐘屬真實人類高熵日常雜訊。</span>
            </label>
            <label class="trn-check">
              <input id="trnBugCb" type="checkbox" ${state.trnCheckBug ? 'checked' : ''} />
              <span>[ 回報壓縮故障 ] 已檢出並剝離「深夜療癒常模 v1.8」偽造補全，提交演算法維運組立案。</span>
            </label>
            <button id="submitTrnBtn" type="button" class="btn-primary" style="align-self:flex-start;" ${canSubmit ? '' : 'disabled'}>
              [ 送出入職測試簽核 #TRN-089 ]
            </button>
          </div>`;
      }
    } else if (chosenObj || slice.isPeijun) {
      const isAmberSlice = slice.listStatus === 'amber';
      const canSubmitBug = Boolean(slice.isTrueBug && isStripped);

      const primaryBtnHtml = isAmberSlice
        ? `<button type="button" class="signoff-btn" data-signoff="human">
             <strong>[ 駁回系統異常：確認為正常人類行為 ]</strong><br/>
             <span style="font-size:11px; color:var(--ink-muted);">解除本筆黃燈誤報標記並寫入人類高熵基準庫。</span>
           </button>`
        : `<button type="button" class="signoff-btn" data-signoff="routine">
             <strong>[ 確認例行壓縮：維持原排程歸檔 ]</strong><br/>
             <span style="font-size:11px; color:var(--ink-muted);">本筆無系統黃燈誤報，完成觀測抽樣後照原排程封存。</span>
           </button>`;

      const bugBtnHtml = canSubmitBug
        ? `<button type="button" class="signoff-btn bug-btn is-ready" data-signoff="bug">
             <strong>[ 回報壓縮故障：提交底層封包異常立案 ]</strong><br/>
             <span style="font-size:11px; color:#bdebfa;">已檢出並剝離異常修補檔，可正式立案並產出技術組回執。</span>
           </button>`
        : `<button type="button" class="signoff-btn bug-btn is-guarded" data-signoff="bug">
             <strong>[ 回報壓縮故障：此處遭系統錯誤補全／合併 ]</strong><br/>
             <span style="font-size:11px; color:var(--ink-muted);">須透過封包探測鏡檢出並剝離底層異常後方可立案。</span>
           </button>`;

      signoffHtml = `
        <div class="signoff-panel fade-up">
          <div class="mono" style="font-size:11.5px; color:var(--ink-muted);">【壓縮品質校準結案簽核】</div>
          <div class="signoff-grid">
            ${primaryBtnHtml}
            ${bugBtnHtml}
          </div>
          ${rejectBoxHtml}
        </div>`;
    }

    el.viewport.innerHTML = `
      <div class="runtime-stage ${slice.moodClass || ''} ${rawOn ? 'raw-mode' : ''} fade-up">
        <div class="runtime-inner">
          <div class="runtime-header">
            <div class="mono" style="font-size:12px; display:flex; flex-wrap:wrap; gap:6px 10px;">
              <span style="color:var(--amber);">${slice.timestamp}（${slice.age}）</span>
              <span style="color:#998f82;">${esc(slice.location)}${slice.id === 'S09' && state.strippedBugs.has('S09') ? ' · 原始陰天影格' : (slice.id === 'S07' && state.strippedBugs.has('S07') ? ' · 磁區 #8104 已隔離' : '')}</span>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:8px;">
              <button id="rawToggleBtn" type="button" class="raw-toggle-btn ${rawOn ? 'active' : ''}">
                [ 檢視封包層 (Raw Inspect)：${rawOn ? '開' : '關'} ]
              </button>
              <button id="backSummaryBtn" type="button" class="tool-btn">[ 暫時退回摘要 ]</button>
            </div>
          </div>

          ${rawOn ? '<div class="raw-banner fade-up">封包探測鏡 (Raw Inspect) 已啟用：點擊上方景窗準星、現場文字段落或物件卡片，即可查驗原始封包或剝離修補檔。</div>' : ''}

          ${renderSceneViewportHtml(slice)}

          <h2 class="scene-title">${esc(slice.title)}</h2>

          <div class="prose-block">${introHtml}</div>

          ${resonanceHtml}

          <div>
            <div class="section-kicker">${esc(objectsSectionKicker)}</div>
            <div class="objects-grid">${objectsHtml}</div>
          </div>

          ${suspectHtml}
          ${dialogueHtml}
          ${interactionHtml}
          ${signoffHtml}
        </div>
      </div>`;

    bindImageFallbacks(el.viewport);
    bindRuntimeEvents(slice);
  }

  function bindRuntimeEvents(slice) {
    const isTrn = slice.isTraining;
    const rawOn = state.rawInspectMode;
    const useVisualSampling = hasVisualHotspots(slice);

    /* 切換全域封包探測鏡 */
    const rawToggleBtn = document.getElementById('rawToggleBtn');
    if (rawToggleBtn) {
      rawToggleBtn.addEventListener('click', () => {
        state.rawInspectMode = !state.rawInspectMode;
        if (!state.rawInspectMode) state.viewportScanFeedback = null;
        audio.playClick(state.rawInspectMode ? 840 : 480, 0.025, 0.028);
        if (state.rawInspectMode && isTrn) {
          hideColleagueMemo();
        }
        renderRuntimeViewport(slice);
      });
    }

    /* 暫時退回摘要 */
    const backSummaryBtn = document.getElementById('backSummaryBtn');
    if (backSummaryBtn) {
      backSummaryBtn.addEventListener('click', () => {
        clearS12Timer();
        clearTrnMemoTimer();
        hideColleagueMemo();
        audio.cutAmbient(true);
        state.viewportState = 'summary';
        state.rawInspectMode = false;
        state.viewportScanFeedback = null;
        renderViewport();
      });
    }

    /* 16:9 景窗圖片熱點雙模式互動（一般採樣觀察／封包探測鏡掃描與剝離） */
    el.viewport.querySelectorAll('[data-hotspot-id]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (state.debugHotspotMode) return;
        const hid = btn.getAttribute('data-hotspot-id');
        const hs = Array.isArray(slice.hotspots) ? slice.hotspots.find(h => h.id === hid) : null;
        if (!hs) return;

        ensureSliceSets(slice.id);

        if (state.rawInspectMode) {
          if (hs.isBugTarget) {
            if (!state.strippedBugs.has(slice.id)) {
              state.viewportScanFeedback = null;
              stripBug(slice);
              return;
            }
            state.viewportScanFeedback = {
              sliceId: slice.id,
              text: `[ 封包探測 // ${hs.label} ] 修補檔已剝離｜原始封包已還原`
            };
            audio.playClick(760, 0.024, 0.025);
            showToast('修補檔已剝離｜原始封包已還原');
            renderRuntimeViewport(slice);
            return;
          }

          /* 一般熱點於封包探測鏡下掃描：回傳完整無補全痕跡 */
          state.viewportScanFeedback = {
            sliceId: slice.id,
            text: `[ 封包探測 // ${hs.label} ] 原始封包完整｜無補全痕跡`
          };
          if (hs.linkedObjectId) {
            state.sampledObjects[slice.id].add(hs.linkedObjectId);
            state.rawInspectedObjects[slice.id].add(hs.linkedObjectId);
          }
          audio.playClick(760, 0.024, 0.025);
          showToast('原始封包完整｜無補全痕跡');
          renderRuntimeViewport(slice);
          return;
        }

        /* 一般模式：點擊熱點解鎖下方文字區物件卡片並展開觀察筆記（S12 餅乾盒同步開蓋） */
        state.viewportScanFeedback = null;
        if (hs.linkedObjectId) {
          const obj = slice.objects.find(o => o.id === hs.linkedObjectId);
          if (!obj) return;
          state.sampledObjects[slice.id].add(obj.id);
          state.inspectedObjects[slice.id].add(obj.id);
          if (obj.tags) collectTags(obj.tags);

          if (obj.isTinProp && slice.tinProps) {
            const shouldOpenTin = !state.s12TinOpen;
            if (!shouldOpenTin) audio.playClick(640, 0.022, 0.024);
            renderRuntimeViewport(slice);
            const cardEl = document.getElementById(`objCard_${obj.id}`);
            if (cardEl) {
              cardEl.classList.add('focus-pulse');
              cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (shouldOpenTin) {
              setTimeout(() => {
                const tinAssembly = document.getElementById('s12TinAssembly');
                const tinLidBtn = document.getElementById('s12TinLidBtn');
                const tinHint = document.getElementById('s12TinHint');
                const tinEvidenceCard = document.getElementById('s12TinEvidenceCard');
                if (!tinAssembly) return;
                state.s12TinOpen = true;
                audio.playTinSlide();
                tinAssembly.classList.add('is-open');
                if (tinLidBtn) {
                  tinLidBtn.setAttribute('aria-expanded', 'true');
                  tinLidBtn.setAttribute('aria-label', '蓋回丹麥鐵餅乾盒蓋');
                }
                if (tinHint) tinHint.textContent = '[ 點擊盒內物件可檢視細節｜點擊鐵盒蓋可蓋回 ]';
                if (tinEvidenceCard) {
                  tinEvidenceCard.classList.remove('hidden');
                  tinEvidenceCard.classList.add('fade-up');
                }
                collectTags(['鐵餅乾盒']);
              }, 90);
            }
            return;
          }

          audio.playClick(640, 0.022, 0.024);
          if (isTrn && !state.strippedBugs.has('TRN01') && !state.trnMemoShown) {
            scheduleTrnMemo(5200);
          }
          renderRuntimeViewport(slice);
          const cardEl = document.getElementById(`objCard_${obj.id}`);
          if (cardEl) {
            cardEl.classList.add('focus-pulse');
            cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
          return;
        }

        /* 無對應文字物件之熱點（如 TRN01 櫃檯方向、S09 假圖風衣剪影）：聚焦對應現場敘述段落，不洩漏故障 */
        audio.playClick(640, 0.022, 0.024);
        if (isTrn && !state.strippedBugs.has('TRN01') && !state.trnMemoShown) {
          scheduleTrnMemo(5200);
        }
        const targetNode = document.getElementById('suspectProbe') || el.viewport.querySelector('.stripped-reveal');
        if (targetNode) {
          targetNode.classList.remove('focus-pulse');
          void targetNode.offsetWidth;
          targetNode.classList.add('focus-pulse');
          targetNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        showToast(`已對焦景窗目標：${hs.label}`);
      });
    });

    /* 無熱點之景窗直接封包掃描（相容備援） */
    const sceneVp = document.getElementById('sceneViewport');
    if (sceneVp && rawOn && !hasVisualHotspots(slice) && !state.debugHotspotMode) {
      sceneVp.addEventListener('click', () => {
        const bugTarget = sceneVp.getAttribute('data-viewport-bug');
        if (bugTarget === slice.id && !state.strippedBugs.has(slice.id)) {
          stripBug(slice);
        }
      });
    }

    /* Shift + D 熱點對位除錯模式事件 */
    if (state.debugHotspotMode && slice.image) {
      bindDebugOverlayEvents(slice);
    }

    /* 重播 S09 撕膜動畫 */
    const replayS09Btn = document.getElementById('replayS09PeelBtn');
    if (replayS09Btn) {
      replayS09Btn.addEventListener('click', () => {
        el.viewport.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => stripBug(slice, true), 180);
      });
    }

    /* 全域文字段落封包探測鏡 */
    if (rawOn) {
      el.viewport.querySelectorAll('[data-probe-id]').forEach(node => {
        node.addEventListener('click', () => {
          const pid = node.getAttribute('data-probe-id');
          if (pid === 'suspect') {
            stripBug(slice);
            return;
          }
          ensureSliceSets(slice.id);
          state.scannedProbes[slice.id].add(pid);
          audio.playClick(760, 0.024, 0.025);
          renderRuntimeViewport(slice);
        });
      });
    }

    /* 物件卡片點擊（常態觀察／重看收合筆記／封包探測掃描） */
    el.viewport.querySelectorAll('[data-obj-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const oid = btn.getAttribute('data-obj-id');
        const obj = slice.objects.find(o => o.id === oid);
        if (!obj) return;
        ensureSliceSets(slice.id);

        if (state.rawInspectMode) {
          state.inspectedObjects[slice.id].add(oid);
          state.rawInspectedObjects[slice.id].add(oid);
          if (obj.isBugObject && !state.strippedBugs.has(slice.id)) {
            stripBug(slice);
            return;
          }
          audio.playClick(760, 0.024, 0.025);
        } else {
          if (useVisualSampling && state.inspectedObjects[slice.id].has(oid)) {
            state.inspectedObjects[slice.id].delete(oid);
          } else {
            state.inspectedObjects[slice.id].add(oid);
          }
          audio.playClick(640, 0.022, 0.024);
          if (isTrn && !state.strippedBugs.has('TRN01') && !state.trnMemoShown) {
            scheduleTrnMemo(5200);
          }
        }
        if (obj.tags) collectTags(obj.tags);
        renderRuntimeViewport(slice);
      });
    });

    /* S06 里昂明信片 3D 翻轉互動（不重繪整頁，讓 3D rotateY 動畫順暢執行＋紙張摩擦音效） */
    const postcardBtn = document.getElementById('s06PostcardBtn');
    const postcardHint = document.getElementById('s06PostcardHint');
    if (postcardBtn) {
      postcardBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.s06PostcardFlipped = !state.s06PostcardFlipped;
        audio.playPaperFlip();
        postcardBtn.classList.toggle('is-flipped', state.s06PostcardFlipped);
        postcardBtn.setAttribute('aria-pressed', state.s06PostcardFlipped ? 'true' : 'false');
        postcardBtn.setAttribute('aria-label', state.s06PostcardFlipped ? '翻回里昂明信片正面照片' : '翻開里昂明信片背面閱讀留言');
        if (postcardHint) {
          postcardHint.textContent = state.s06PostcardFlipped
            ? '[ 點擊明信片翻回正面照片 ]'
            : '[ 點擊明信片翻面，檢視背面手寫留言 ]';
        }
        if (state.s06PostcardFlipped) {
          unlockPeijunArchive(false);
        }
      });
    }

    /* S12 丹麥鐵餅乾盒開蓋互動（不重繪整頁，讓滑開動畫流暢執行） */
    const tinLidBtn = document.getElementById('s12TinLidBtn');
    const tinAssembly = document.getElementById('s12TinAssembly');
    const tinHint = document.getElementById('s12TinHint');
    const tinEvidenceCard = document.getElementById('s12TinEvidenceCard');
    const tinPropDetail = document.getElementById('s12TinPropDetail');
    const tinPropDetailTag = document.getElementById('s12TinPropDetailTag');
    const tinPropDetailText = document.getElementById('s12TinPropDetailText');
    if (tinLidBtn && tinAssembly) {
      tinLidBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.s12TinOpen = !state.s12TinOpen;
        audio.playTinSlide();
        tinAssembly.classList.toggle('is-open', state.s12TinOpen);
        tinLidBtn.setAttribute('aria-expanded', state.s12TinOpen ? 'true' : 'false');
        tinLidBtn.setAttribute('aria-label', state.s12TinOpen ? '蓋回丹麥鐵餅乾盒蓋' : '滑開丹麥鐵餅乾盒蓋');
        if (tinHint) {
          tinHint.textContent = state.s12TinOpen
            ? '[ 點擊盒內物件可檢視細節｜點擊鐵盒蓋可蓋回 ]'
            : '[ 點擊藍色鐵盒蓋滑開，確認盒內物證 ]';
        }
        if (tinEvidenceCard) {
          tinEvidenceCard.classList.toggle('hidden', !state.s12TinOpen);
          if (state.s12TinOpen) tinEvidenceCard.classList.add('fade-up');
        }
        if (tinPropDetail && !state.s12TinOpen) {
          tinPropDetail.classList.add('hidden');
        }
        if (state.s12TinOpen) collectTags(['鐵餅乾盒']);
      });
    }

    /* S12 盒內實物點擊檢視（明信片／廢紙團與 S10 五金行墊片） */
    el.viewport.querySelectorAll('[data-tin-prop]').forEach(propBtn => {
      propBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!state.s12TinOpen) return;
        const propType = propBtn.getAttribute('data-tin-prop');
        const meta = getTinEvidenceMeta(slice);
        state.s12SelectedProp = propType;
        if (propType === 'card') audio.playPaperFlip();
        else audio.playClick(920, 0.025, 0.024);

        el.viewport.querySelectorAll('[data-tin-prop]').forEach(b => {
          b.classList.toggle('is-selected', b.getAttribute('data-tin-prop') === propType);
        });
        if (tinPropDetail && tinPropDetailTag && tinPropDetailText) {
          tinPropDetailTag.textContent = propType === 'washers' ? meta.washersDetailTag : meta.cardDetailTag;
          tinPropDetailText.textContent = propType === 'washers' ? meta.washersDetailText : meta.cardDetailText;
          tinPropDetail.classList.remove('hidden', 'fade-up');
          void tinPropDetail.offsetWidth;
          tinPropDetail.classList.add('fade-up');
        }
      });
    });

    syncS12DevBar();

    /* S12 10 秒靜默微塵停留 */
    const startS12Btn = document.getElementById('startS12Btn');
    if (startS12Btn) {
      startS12Btn.addEventListener('click', () => {
        audio.playClick(520, 0.025, 0.024);
        state.s12PauseActive = true;
        renderRuntimeViewport(slice);
        let elapsed = 0;
        let thoughtShown = false;
        state.s12Timer = setInterval(() => {
          elapsed += 0.2;
          const rem = Math.max(0, Math.ceil(10 - elapsed));
          const cd = document.getElementById('s12Countdown');
          const fl = document.getElementById('s12Fill');
          const th = document.getElementById('s12Thought');
          if (cd) cd.textContent = `${rem}s`;
          if (fl) fl.style.width = `${Math.min(100, (elapsed / 10) * 100)}%`;
          if (elapsed >= 5.5 && !thoughtShown && th) {
            thoughtShown = true;
            th.textContent = buildS12DynamicThought();
            th.classList.add('visible');
          }
          if (elapsed >= 10) {
            clearS12Timer();
            state.s12PauseDone = true;
            renderRuntimeViewport(slice);
          }
        }, 200);
      });
    }

    /* 主觀黑箱補插心境選擇 */
    el.viewport.querySelectorAll('[data-choice-key]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-choice-key');
        const c = slice.choices.find(x => x.key === key);
        if (!c) return;
        audio.playClick(580, 0.024, 0.026);
        state.choicesBySlice[slice.id] = key;
        if (slice.id === 'S06') state.s06Choice = key;
        const rec = state.unfoldHistory.find(h => h.sliceId === slice.id);
        if (rec) {
          rec.shortLog = c.shortLog;
          if (c.artifactOverride) rec.artifact = c.artifactOverride;
        }
        renderRuntimeViewport(slice);
      });
    });

    /* #TRN-089 未剝離直接點擊結案 -> 同事延遲備忘提示（回報壓縮故障同時觸發冷調退件） */
    if (isTrn) {
      const earlyHuman = document.getElementById('trnEarlyCloseHumanBtn');
      const earlyBug = document.getElementById('trnEarlyCloseBugBtn');
      if (earlyHuman) {
        earlyHuman.addEventListener('click', () => showColleagueMemo('early_close'));
      }
      if (earlyBug) {
        earlyBug.addEventListener('click', () => {
          audio.playDeny();
          state.signoffRejectMsg['TRN01'] = '公務退件：未檢出底層封包異常，不予立案。';
          showToast('未檢出底層封包異常，不予立案');
          renderRuntimeViewport(slice);
          showColleagueMemo('early_close');
        });
      }

      const cbH = document.getElementById('trnHumanCb');
      const cbB = document.getElementById('trnBugCb');
      const sub = document.getElementById('submitTrnBtn');
      if (cbH) cbH.addEventListener('change', () => {
        state.trnCheckHuman = cbH.checked;
        audio.playClick(640, 0.02, 0.022);
        renderRuntimeViewport(slice);
      });
      if (cbB) cbB.addEventListener('change', () => {
        state.trnCheckBug = cbB.checked;
        audio.playClick(640, 0.02, 0.022);
        renderRuntimeViewport(slice);
      });
      if (sub) sub.addEventListener('click', () => submitSignOff(slice, 'training'));
    }

    /* 正式工單公務簽核（依升級一邏輯檢核） */
    el.viewport.querySelectorAll('[data-signoff]').forEach(btn => {
      btn.addEventListener('click', () => submitSignOff(slice, btn.getAttribute('data-signoff')));
    });
  }

  /* Shift + D 熱點對位除錯工具：拖曳框選矩形、單擊取點、一鍵複製 JSON 片段 */
  function bindDebugOverlayEvents(slice) {
    const overlay = document.getElementById('debugDrawOverlay');
    const selBox = document.getElementById('debugSelectionBox');
    const ptMarker = document.getElementById('debugPointMarker');
    const coordsText = document.getElementById('debugCoordsText');
    const copyBtn = document.getElementById('debugCopyJsonBtn');
    const closeBtn = document.getElementById('debugCloseBtn');
    const hud = document.getElementById('debugHud');
    const sceneVp = document.getElementById('sceneViewport');
    if (!overlay || !sceneVp) return;

    const round1 = (n) => Math.round(n * 10) / 10;
    const clampPct = (n) => Math.max(0, Math.min(100, n));
    const toPct = (clientX, clientY) => {
      const r = sceneVp.getBoundingClientRect();
      return {
        x: round1(clampPct(((clientX - r.left) / Math.max(1, r.width)) * 100)),
        y: round1(clampPct(((clientY - r.top) / Math.max(1, r.height)) * 100))
      };
    };

    let dragging = false;
    let pointerId = null;
    let startPt = { x: 0, y: 0 };
    let curPt = { x: 0, y: 0 };

    if (hud) {
      hud.addEventListener('pointerdown', (e) => e.stopPropagation());
      hud.addEventListener('click', (e) => e.stopPropagation());
    }

    overlay.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      pointerId = e.pointerId;
      try { overlay.setPointerCapture(pointerId); } catch {}
      startPt = toPct(e.clientX, e.clientY);
      curPt = { ...startPt };
      if (ptMarker) ptMarker.classList.remove('visible');
      if (selBox) {
        selBox.classList.add('visible');
        selBox.style.left = `${startPt.x}%`;
        selBox.style.top = `${startPt.y}%`;
        selBox.style.width = '0%';
        selBox.style.height = '0%';
      }
      if (coordsText) coordsText.textContent = `POINT // left:${startPt.x}% top:${startPt.y}%`;
    });

    overlay.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;
      curPt = toPct(e.clientX, e.clientY);
      const left = round1(Math.min(startPt.x, curPt.x));
      const top = round1(Math.min(startPt.y, curPt.y));
      const width = round1(Math.abs(curPt.x - startPt.x));
      const height = round1(Math.abs(curPt.y - startPt.y));
      if (selBox) {
        selBox.style.left = `${left}%`;
        selBox.style.top = `${top}%`;
        selBox.style.width = `${width}%`;
        selBox.style.height = `${height}%`;
      }
      if (coordsText) {
        coordsText.textContent = `L:${left}% T:${top}% W:${width}% H:${height}%`;
      }
    });

    function finishDraw(e) {
      if (!dragging) return;
      dragging = false;
      try { overlay.releasePointerCapture(pointerId); } catch {}
      if (e && typeof e.clientX === 'number') {
        curPt = toPct(e.clientX, e.clientY);
      }
      const left = round1(Math.min(startPt.x, curPt.x));
      const top = round1(Math.min(startPt.y, curPt.y));
      const width = round1(Math.abs(curPt.x - startPt.x));
      const height = round1(Math.abs(curPt.y - startPt.y));
      const phase = getSlicePhase(slice);

      if (width >= 1 || height >= 1) {
        const snippetObj = {
          id: `hs_${slice.id.toLowerCase()}_custom`,
          label: '物件名稱',
          left,
          top,
          width,
          height,
          linkedObjectId: null,
          isBugTarget: false,
          activePhase: phase
        };
        const json = JSON.stringify(snippetObj, null, 2);
        state.debugMeasurement = { sliceId: slice.id, type: 'rect', left, top, width, height, json };
        if (selBox) {
          selBox.classList.add('visible');
          selBox.style.left = `${left}%`;
          selBox.style.top = `${top}%`;
          selBox.style.width = `${width}%`;
          selBox.style.height = `${height}%`;
        }
        if (ptMarker) ptMarker.classList.remove('visible');
        if (coordsText) coordsText.textContent = `L:${left}% T:${top}% W:${width}% H:${height}%`;
      } else {
        const pointObj = { left: startPt.x, top: startPt.y };
        const json = JSON.stringify(pointObj, null, 2);
        state.debugMeasurement = { sliceId: slice.id, type: 'point', left: startPt.x, top: startPt.y, width: 0, height: 0, json };
        if (selBox) selBox.classList.remove('visible');
        if (ptMarker) {
          ptMarker.classList.add('visible');
          ptMarker.style.left = `${startPt.x}%`;
          ptMarker.style.top = `${startPt.y}%`;
        }
        if (coordsText) coordsText.textContent = `POINT // left:${startPt.x}% top:${startPt.y}%`;
      }

      if (copyBtn) {
        copyBtn.disabled = false;
        copyBtn.textContent = '[ 複製 JSON ]';
      }
      audio.playClick(740, 0.018, 0.02);
    }

    overlay.addEventListener('pointerup', finishDraw);
    overlay.addEventListener('pointercancel', finishDraw);

    if (copyBtn) {
      copyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const m = state.debugMeasurement;
        if (!m || !m.json) return;
        const ok = await copyTextToClipboard(m.json);
        audio.playClick(ok ? 860 : 280, 0.022, 0.024);
        copyBtn.textContent = ok ? '[ 已複製 JSON ]' : '[ 複製失敗 ]';
        showToast(ok ? '已複製熱點座標 JSON 片段，可直接貼回 data.js。' : '無法存取剪貼簿，請手動記錄上方座標。');
        setTimeout(() => {
          const btnNow = document.getElementById('debugCopyJsonBtn');
          if (btnNow) btnNow.textContent = '[ 複製 JSON ]';
        }, 1600);
      });
    }

    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.debugHotspotMode = false;
        state.debugS12Branch = null;
        state.debugS12Washers = null;
        audio.playClick(420, 0.02, 0.022);
        showToast('已關閉熱點對位除錯模式');
        syncS12DevBar();
        renderRuntimeViewport(slice);
      });
    }
  }

  /* 提交簽核 -> 依升級一規則檢核立案條件，產生《演算法維運組回執》與資料捨棄日誌 */
  function submitSignOff(slice, kind) {
    const stripped = state.strippedBugs.has(slice.id);

    /* 升級一規則 2：「回報壓縮故障」僅於真 BUG 經封包探測鏡剝離修補檔後才可提交，否則公務退件 */
    if (kind === 'bug' && !(slice.isTrueBug && stripped)) {
      audio.playDeny();
      state.signoffRejectMsg[slice.id] = '公務退件：未檢出底層封包異常，不予立案。';
      showToast('未檢出底層封包異常，不予立案');
      const prevTop = el.viewport.scrollTop;
      renderRuntimeViewport(slice);
      el.viewport.scrollTop = prevTop;
      const box = document.getElementById('signoffRejectBox');
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    /* 升級一規則 1：「駁回系統異常」僅適用於原本標記為黃燈的切片 */
    if (kind === 'human' && slice.listStatus !== 'amber') {
      audio.playDeny();
      showToast('本筆切片非系統黃燈誤報項目，無須執行異常駁回。');
      return;
    }

    clearS12Timer();
    clearTrnMemoTimer();
    hideColleagueMemo();
    audio.cutAmbient(true);
    delete state.signoffRejectMsg[slice.id];
    state.viewportScanFeedback = null;

    let receiptTitle = '';
    let receiptCode = '';
    let lines = [];
    let isAmber = false;
    let orderSummary = '';

    const archiveCode = slice.isPeijun ? '8104' : '7742';
    const summaryLenLabel = slice.isPeijun ? '40 字' : '39 字';

    if (kind === 'training') {
      state.dismissedAmberIds.add('TRN01');
      receiptTitle = '演算法維運組回執｜工單 #TRN-089';
      lines = [
        '入職校準測試已完成。',
        '1. 「茶葉蛋鍋前靜止 4 分鐘」已解除黃燈誤報並登錄人類高熵行為基準庫，降低未來演算法誤報率。',
        '2. 已撤除「深夜療癒常模 v1.8」偽造補全段落，並將反公式化權重寫入壓縮器 v4.3。',
        '排程註記：測試樣本 #TRN-089 經校準確認無損，主檔摘要維持原狀，不予變更。'
      ];
      isAmber = true;
    } else if (kind === 'bug') {
      isAmber = true;
      if (slice.id === 'S02') {
        receiptCode = 'ERR-7742-S02-CLICHE';
        receiptTitle = '演算法維運組回執｜工單 #QA-7742-S02';
        lines = [
          '狀態：已正式立案並寫入壓縮器 v4.3 核心修正權重。',
          '1. 已清除 S02 區段「苦情孝道自我犧牲常模 v2.4」偽造補全：系統係偵測到「父親中風住院＋留學簡章過期」高權重標籤，擅自套用八點檔棄夢修補檔，將單純疲憊拖過截止日竄改為含淚棄夢橋段。',
          '2. 已恢復原始 6.4 秒候診區紀錄，防止戲劇化常模回流訓練集造成全域歷史模型崩潰（Model Collapse）。',
          '排程重申：編號 #7742 經校準確認無損，仍依冷儲存空間配額排程壓縮為 39 字官方摘要入庫。'
        ];
        orderSummary = '#QA-7742-S02｜已立案清除苦情孝道常模修補檔並寫入 v4.3 權重';
      } else if (slice.id === 'S09') {
        receiptCode = 'ERR-7742-S09-CLICHE';
        receiptTitle = '演算法維運組回執｜工單 #QA-7742-S09';
        lines = [
          '狀態：已正式立案並寫入壓縮器 v4.3 核心修正權重。',
          '1. 已清除 S09 區段「中年重逢常模 v3.2」偽造補全：系統係擅自抓取 #7742 自身 S03（1996 賀伯颱風與花車風衣）記憶快取強行拼貼偶像劇修補檔，完全無視關聯對象當時人並不在台灣。',
          '2. 已恢復原始 8.1 秒買厚片吐司鄰居紀錄，防止過度平滑樣板回流訓練集造成全域歷史模型崩潰（Model Collapse）。',
          '排程重申：編號 #7742 經校準確認無損，仍依冷儲存空間配額排程壓縮為 39 字官方摘要入庫。'
        ];
        orderSummary = '#QA-7742-S09｜已立案清除 S03 記憶快取強行拼貼修補檔並寫入 v4.3 權重';
      } else if (slice.id === 'S07') {
        receiptCode = 'ERR-7742-S07-BLEED';
        receiptTitle = '演算法維運組回執｜工單 #QA-7742-S07';
        lines = [
          '狀態：已正式立案並切斷跨年代磁區指標沾黏。',
          '1. 偵測到跨磁區資料沾黏，異常封包來源指向鄰近檔案 #8104（2021 防疫封包），已分離 #7742 (2009-01) 與 #8104 之共用早餐店資產。',
          '2. 已調高壓縮器 v4.3 跨年代去重隔離門檻，並掛載 #8104 磁區供交叉稽核。',
          '排程重申：編號 #7742 經校準確認無損，仍依冷儲存空間配額排程壓縮為 39 字官方摘要入庫。'
        ];
        orderSummary = '#QA-7742-S07｜已立案切斷跨磁區資料沾黏（來源 #8104 2021 防疫封包）';
      } else if (slice.id === 'P04' && slice.bugInfo) {
        receiptCode = slice.bugInfo.receiptCode;
        receiptTitle = `演算法維運組回執｜${slice.bugInfo.receiptCode}`;
        lines = [
          `狀態：已正式立案（回執編號 ${slice.bugInfo.receiptCode}）並寫入壓縮器 v4.3 反濾鏡修正權重。`,
          `1. 已撤除「${slice.bugInfo.patchName}」偽造散文段落，還原 2006 年里昂地下室跳電吵架後衝赴郵局寄信之原始封包。`,
          `2. ${slice.bugInfo.techLog}`,
          '排程重申：編號 #8104 經校準確認無損，仍依冷儲存空間配額排程壓縮為 40 字官方摘要入庫。'
        ];
        orderSummary = `#QA-8104-P04｜${slice.bugInfo.receiptCode} 已撤除旅歐藝文濾鏡修補檔`;
      }
    } else if (kind === 'human') {
      state.dismissedAmberIds.add(slice.id);
      receiptTitle = `高熵行為基準庫覆核回執｜工單 #QA-${archiveCode}-${slice.id}`;
      lines = [
        '狀態：已解除系統黃燈誤報標記，並寫入人類真實高熵行為基準庫。',
        '觀測員確認本筆屬真實人類反應而非壞檔，已調降此類日常於未來壓縮管線中之異常誤報權重。',
        `排程重申：外部檔案 ${summaryLenLabel}官方摘要無須修訂，照原排程冷儲存歸檔。`
      ];
      orderSummary = `#QA-${archiveCode}-${slice.id}｜已解除黃燈誤報並寫入真實人類高熵基準庫`;
    } else {
      receiptTitle = `例行抽樣歸檔回執｜工單 #QA-${archiveCode}-${slice.id}`;
      lines = [
        '狀態：例行壓縮切片抽樣覆核完成。',
        '本筆未檢出底層封包故障亦無系統黃燈誤報，已記錄抽樣觀測軌跡。',
        `排程重申：外部檔案 ${summaryLenLabel}官方摘要無須修訂，照原排程冷儲存歸檔。`
      ];
      orderSummary = `#QA-${archiveCode}-${slice.id}｜已完成例行壓縮抽樣覆核`;
    }

    if (!slice.isTraining && orderSummary) {
      state.v43Orders = state.v43Orders.filter(x => !x.startsWith(`#QA-${archiveCode}-${slice.id}`));
      state.v43Orders.push(orderSummary);
    }

    state.signedOffSlices[slice.id] = { receiptTitle, receiptCode, kind, lines, isAmber };
    state.viewportState = 'receipt';
    renderTopBar();
    renderLeftColumn();
    renderReceiptViewport(slice);
  }

  function renderReceiptViewport(slice) {
    const rec = state.signedOffSlices[slice.id];
    if (!rec) {
      state.viewportState = 'summary';
      renderSummaryViewport(slice);
      return;
    }
    const isTrn = slice.isTraining;
    const mb = (1.09 + (slice.yearNum % 9) * 0.08).toFixed(2);

    el.viewport.innerHTML = `
      <div class="receipt-stage grid-bg snap-in">
        <div class="receipt-card">
          <div class="qa-receipt-box ${rec.isAmber ? 'amber-receipt' : ''}">
            <div style="font-weight:600; margin-bottom:6px;">&gt; [ ${esc(rec.receiptTitle)} ]</div>
            ${rec.lines.map(l => `<div>${esc(l)}</div>`).join('')}
          </div>

          <div class="discard-box">
            <div>&gt; 正在將現場重新壓縮為標準摘要...</div>
            <div>&gt; 已捨棄無效雜訊（共 ${mb} MB）：</div>
            <ul class="discard-list">
              ${slice.discardNoise.map((d, i) => `<li class="discard-item" id="disc_${i}">${esc(d)}</li>`).join('')}
            </ul>
            <div id="discDone" style="opacity:0; transition:opacity 0.3s; color:var(--ink);">
              &gt; 歸檔完成。外部檔案摘要無須修訂。
            </div>
          </div>

          <div class="btn-row">
            ${isTrn
              ? '<button id="enterMainAfterTrnBtn" type="button" class="btn-primary">[ 領取正式工單：#7742 陳建明 ]</button>'
              : `<button id="foldBackBtn" type="button" class="btn-primary">[ 摺疊退回黑底摘要 ]</button>
                 ${state.quota <= 0 ? '<button id="goEndReceiptBtn" type="button" class="tool-btn highlight" style="padding:11px 16px;">[ 進入終局雙視窗對照 → ]</button>' : ''}`}
          </div>
        </div>
      </div>`;

    slice.discardNoise.forEach((_, i) => {
      setTimeout(() => {
        const li = document.getElementById(`disc_${i}`);
        if (li) li.classList.add('show');
      }, 180 + i * 250);
    });
    setTimeout(() => {
      const done = document.getElementById('discDone');
      if (done) done.style.opacity = '1';
    }, 180 + slice.discardNoise.length * 250);

    const enterMainBtn = document.getElementById('enterMainAfterTrnBtn');
    if (enterMainBtn) enterMainBtn.addEventListener('click', () => enterMainMode());
    const foldBtn = document.getElementById('foldBackBtn');
    if (foldBtn) {
      foldBtn.addEventListener('click', () => {
        audio.playClick(540, 0.022, 0.026);
        state.viewportState = 'summary';
        renderViewport();
      });
    }
    const goEndBtn = document.getElementById('goEndReceiptBtn');
    if (goEndBtn) goEndBtn.addEventListener('click', () => enterEndgame());
  }

  /* ===================================================================
     9. 模組五（B3）：1986–2026 雙軸時間軸拓樸星圖與 79 字歸檔壓縮
     =================================================================== */
  function buildDualStarMapSVG() {
    const w = 820;
    const h = 404;
    const padL = 104;
    const padR = 34;
    const yTop = 152;
    const yBot = 290;
    const yScale = 358;
    const mapX = yr => padL + ((yr - 1986) / (2026 - 1986)) * (w - padL - padR);

    const isDual = Boolean(state.peijunUnlocked);
    const chenSlices = getArchiveSlices('#7742');
    const peijunSlices = getArchiveSlices('#8104');
    const scaleYears = [1986, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2026];

    const gridTicksHtml = scaleYears.map(yr => {
      const x = mapX(yr).toFixed(1);
      return `
        <line x1="${x}" y1="116" x2="${x}" y2="${yScale}" stroke="rgba(147,158,171,0.08)" stroke-width="1" />
        <line x1="${x}" y1="${yScale - 4}" x2="${x}" y2="${yScale + 4}" stroke="rgba(147,158,171,0.34)" stroke-width="1" />
        <text x="${x}" y="${yScale + 20}" fill="#606b79" font-size="11.5" text-anchor="middle" font-family="JetBrains Mono, monospace">${yr}</text>`;
    }).join('');

    /* 拓樸弧線定義 */
    const arcElements = [];
    const crossDefs = [
      {
        id: 'arc_1996',
        from: 'S03', to: 'P01',
        y1Yr: 1996, y2Yr: 1996,
        bendX: -20,
        kind: 'solid',
        shortLabel: '1996',
        labelAnchor: 'end',
        labelDx: -24,
        labelY: 224,
        detail: '1996｜同時空重疊（S03 ↔ P01）'
      },
      {
        id: 'arc_1999',
        from: 'S04', to: 'P02',
        y1Yr: 1999, y2Yr: 1999,
        bendX: 19,
        kind: 'solid',
        shortLabel: '1999',
        labelAnchor: 'start',
        labelDx: 22,
        labelY: 206,
        detail: '1999｜時空接續（S04 ↔ P02）'
      },
      {
        id: 'arc_2006',
        from: 'S06', to: 'P04',
        y1Yr: 2006, y2Yr: 2006,
        bendX: 20,
        kind: 'solid',
        shortLabel: '2006',
        labelAnchor: 'start',
        labelDx: 24,
        labelY: 214,
        detail: '2006｜跨國實體郵件（S06 ↔ P04）'
      },
      {
        id: 'arc_bleed',
        from: 'S07', to: 'P07',
        y1Yr: 2009, y2Yr: 2021,
        bendX: 0,
        kind: 'dashed',
        shortLabel: '2009 ↔ 2021',
        labelAnchor: 'middle',
        labelDx: 0,
        labelY: 248,
        detail: '2009 ↔ 2021｜無實體交會・跨期滲漏（S07 ↔ P07）'
      }
    ];

    if (isDual) {
      crossDefs.forEach((a, idx) => {
        const visible = state.unfoldedIds.has(a.from) || state.unfoldedIds.has(a.to);
        if (!visible) return;
        const x1 = mapX(a.y1Yr);
        const x2 = mapX(a.y2Yr);
        const midX = (x1 + x2) / 2 + a.bendX;
        const midY = a.kind === 'dashed' ? 236 : (yTop + yBot) / 2;
        const d = `M ${x1.toFixed(1)} ${yTop} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${x2.toFixed(1)} ${yBot}`;
        const lx = a.kind === 'dashed' ? ((x1 + x2) / 2 + 6) : (x1 + a.labelDx);
        const strokeCol = a.kind === 'dashed' ? 'rgba(91,192,216,0.62)' : 'rgba(242,196,109,0.58)';
        const dashAttr = a.kind === 'dashed' ? 'stroke-dasharray="5 4"' : '';
        const textCol = a.kind === 'dashed' ? '#7fd1e6' : '#e6c483';

        arcElements.push(`
          <g class="star-arc-group star-reveal" style="animation-delay:${(0.45 + idx * 0.14).toFixed(2)}s;" data-arc-id="${a.id}" data-arc-detail="${esc(a.detail)}" tabindex="0" role="button" aria-label="${esc(a.detail)}">
            <path d="${d}" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke" class="star-arc-hit" />
            <path d="${d}" fill="none" stroke="${strokeCol}" stroke-width="${a.kind === 'dashed' ? '1.35' : '1.6'}" ${dashAttr} filter="url(#arcGlow)" class="star-arc-path" />
            <text x="${lx.toFixed(1)}" y="${a.labelY}" fill="${textCol}" font-size="11.5" text-anchor="${a.labelAnchor}" font-family="JetBrains Mono, monospace" class="star-arc-tag">${esc(a.shortLabel)}</text>
          </g>`);
      });
    }

    /* 單側演算法幻覺回折線：僅於 S09 真 BUG 已被剝離時於上軸上方繪製，完全不觸及下軸 */
    if (state.strippedBugs.has('S09')) {
      const xS03 = mapX(1996);
      const xS09 = mapX(2015);
      const midX = (xS03 + xS09) / 2;
      const dLoop = `M ${xS03.toFixed(1)} ${yTop} Q ${midX.toFixed(1)} 34 ${xS09.toFixed(1)} ${yTop}`;
      const loopDetail = '1996 ↺ 2015｜單側快取拼貼（未觸及 #8104）';
      arcElements.push(`
        <g class="star-arc-group star-reveal" style="animation-delay:0.95s;" data-arc-id="arc_s09_loop" data-arc-detail="${esc(loopDetail)}" tabindex="0" role="button" aria-label="${esc(loopDetail)}">
          <path d="${dLoop}" fill="none" stroke="transparent" stroke-width="18" pointer-events="stroke" class="star-arc-hit" />
          <path d="${dLoop}" fill="none" stroke="rgba(91,192,216,0.78)" stroke-width="1.35" stroke-dasharray="2.2 3.6" filter="url(#arcGlow)" class="star-arc-path" />
          <circle cx="${(xS09 - 4).toFixed(1)}" cy="${(yTop - 10).toFixed(1)}" r="2.2" fill="#5bc0d8" />
          <text x="${midX.toFixed(1)}" y="74" fill="#8ad8ec" font-size="11.5" text-anchor="middle" font-family="JetBrains Mono, monospace" class="star-arc-tag">1996 ↺ 2015｜單側快取拼貼（未觸及 #8104）</text>
        </g>`);
    }

    /* 繪製單軸節點 */
    const renderAxisNodes = (slices, yAxis, labelOffsetY, isBottom) => {
      return slices.map((s, idx) => {
        const cx = mapX(s.yearNum);
        const unfolded = state.unfoldedIds.has(s.id);
        const stripped = state.strippedBugs.has(s.id);
        const labelY = yAxis + labelOffsetY;
        const delay = (0.18 + idx * 0.045).toFixed(2);

        const coreCircle = unfolded
          ? `<circle cx="${cx.toFixed(1)}" cy="${yAxis}" r="6.5" fill="${isBottom ? '#f2eadb' : '#f2c46d'}" filter="url(#starGlow)" class="star-node-dot is-read" />
             <circle cx="${cx.toFixed(1)}" cy="${yAxis}" r="2.3" fill="#ffffff" class="star-node-core" />`
          : `<circle cx="${cx.toFixed(1)}" cy="${yAxis}" r="4.6" fill="#0c0e11" stroke="rgba(147,158,171,0.38)" stroke-width="1.3" class="star-node-dot is-unread" />`;

        const bugRing = stripped
          ? `<circle cx="${cx.toFixed(1)}" cy="${yAxis}" r="11.5" fill="none" stroke="#5bc0d8" stroke-width="1.35" stroke-dasharray="5.5 3 2 3" class="star-bug-ring" />`
          : '';

        const idFill = unfolded ? (isBottom ? '#e6decb' : '#e6c483') : 'rgba(147,158,171,0.44)';
        const hitTop = isBottom ? (yAxis - 14) : (yAxis - 30);

        return `
          <g class="star-node-group star-reveal" style="animation-delay:${delay}s;" data-node-id="${esc(s.id)}" data-node-read="${unfolded ? '1' : '0'}" tabindex="0" role="button" aria-label="${esc(s.id)} ${esc(s.yearLabel)}">
            <rect x="${(cx - 17).toFixed(1)}" y="${hitTop}" width="34" height="44" fill="transparent" pointer-events="all" class="star-node-hit" />
            ${bugRing}
            ${coreCircle}
            <text x="${cx.toFixed(1)}" y="${labelY}" fill="${idFill}" font-size="11.5" text-anchor="middle" font-family="JetBrains Mono, monospace" class="star-node-label">${esc(s.id)}</text>
          </g>`;
      }).join('');
    };

    const chenNodesHtml = renderAxisNodes(chenSlices, yTop, -18, false);
    const peijunAxisHtml = isDual
      ? `
        <text x="14" y="${yBot - 5}" fill="#7fd1e6" font-size="13" font-weight="600" font-family="JetBrains Mono, monospace">#8104</text>
        <text x="14" y="${yBot + 13}" fill="#939eab" font-size="12" font-family="Noto Sans TC, sans-serif">許珮君</text>
        <line x1="${padL}" y1="${yBot}" x2="${w - padR}" y2="${yBot}" stroke="rgba(91,192,216,0.28)" stroke-width="1.35" />
        ${renderAxisNodes(peijunSlices, yBot, 24, true)}`
      : `
        <text x="14" y="${yBot - 3}" fill="rgba(96,107,121,0.55)" font-size="12" font-family="JetBrains Mono, monospace">鄰近磁區</text>
        <text x="14" y="${yBot + 14}" fill="rgba(96,107,121,0.45)" font-size="11" font-family="Noto Sans TC, sans-serif">未掛載</text>
        <line x1="${padL}" y1="${yBot}" x2="${w - padR}" y2="${yBot}" stroke="rgba(96,107,121,0.26)" stroke-width="1.2" stroke-dasharray="5 6" />
        <text x="${((padL + w - padR) / 2).toFixed(1)}" y="${yBot - 10}" fill="rgba(147,158,171,0.45)" font-size="11.5" text-anchor="middle" font-family="JetBrains Mono, monospace">[ 鄰近磁區未掛載 ]</text>`;

    return `
      <svg id="b3StarMapSvg" class="b3-starmap-svg" viewBox="0 0 ${w} ${h}" width="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label="1986–2026 雙軸時間軸拓樸星圖">
        <defs>
          <filter id="starGlow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id="arcGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <!-- 頂部極低調標尺註記 -->
        <text x="14" y="24" fill="#606b79" font-size="11" letter-spacing="0.08em" font-family="JetBrains Mono, monospace">TEMPORAL TOPOLOGY // 1986–2026</text>

        <!-- 年份垂直格線與底部刻度 -->
        ${gridTicksHtml}
        <line x1="${padL}" y1="${yScale}" x2="${w - padR}" y2="${yScale}" stroke="rgba(147,158,171,0.2)" stroke-width="1" />

        <!-- 跨軸拓樸弧線與單側回折線 -->
        ${arcElements.join('')}

        <!-- 上軸：#7742 陳建明 -->
        <text x="14" y="${yTop - 5}" fill="#d99b26" font-size="13" font-weight="600" font-family="JetBrains Mono, monospace">#7742</text>
        <text x="14" y="${yTop + 13}" fill="#939eab" font-size="12" font-family="Noto Sans TC, sans-serif">陳建明</text>
        <line x1="${padL}" y1="${yTop}" x2="${w - padR}" y2="${yTop}" stroke="rgba(217,155,38,0.3)" stroke-width="1.35" />
        ${chenNodesHtml}

        <!-- 下軸：#8104 許珮君（或未掛載虛線） -->
        ${peijunAxisHtml}
      </svg>`;
  }

  function returnFromEndgame() {
    clearEndgameTimers();
    audio.playClick(620, 0.022, 0.025);
    state.mode = 'main';
    el.viewEndgame.classList.add('hidden');
    el.viewWorkspace.classList.remove('hidden');
    syncS12DevBar();
    renderAll();
  }

  function renderEndgame() {
    clearEndgameTimers();
    const isDual = Boolean(state.peijunUnlocked);

    /* 收集客觀公務紀錄（嚴禁計分板、百分比或好壞評價） */
    const dismissedList = Array.from(state.dismissedAmberIds)
      .filter(id => id !== 'TRN01' && (isDual || !id.startsWith('P')))
      .sort();
    const dismissedText = dismissedList.length ? dismissedList.join('、') : '無';

    const receiptCodes = [];
    Object.entries(state.signedOffSlices).forEach(([id, rec]) => {
      if (id === 'TRN01') return;
      if (!isDual && id.startsWith('P')) return;
      if (rec && rec.kind === 'bug' && rec.receiptCode) {
        receiptCodes.push(rec.receiptCode);
      }
    });
    const receiptText = receiptCodes.length ? receiptCodes.join('、') : '無';

    let s12ResidueText = '無變更紀錄';
    if (state.s06Choice === 'settled_distance') {
      s12ResidueText = '里昂明信片夾附國光號票根妥善收存於鐵盒內。';
    } else if (state.s06Choice === 'raw_ache') {
      s12ResidueText = '里昂明信片背面塗黑並揉皺留存於鐵盒內。';
    } else if (state.s06Choice === 'shelved_fatigue') {
      s12ResidueText = '里昂明信片原封置於鐵盒底層未拆讀。';
    }

    const peijunSummaryText = PEIJUN_ARCHIVE ? PEIJUN_ARCHIVE.officialSummary : '';
    const finalMetaLine = isDual
      ? '[ 排程壓縮完成｜四十年間兩份獨立封包已折疊為 79 字唯讀摘要 ]'
      : '[ 排程壓縮完成｜封包已折疊為 39 字唯讀摘要 ]';

    el.viewEndgame.innerHTML = `
      <div class="endgame-left grid-bg fade-up">
        <div class="b3-left-stack">
          <div>
            <div class="mono" style="font-size:11px; color:var(--cyan); letter-spacing:0.08em;">SCHEDULED COMPRESSION // 不可逆排程壓縮與冷儲存歸檔</div>
            <h2 style="margin:4px 0 0; font-size:20px; color:#fff;">排程歸檔壓縮回執</h2>
          </div>

          <div id="b3RitualLog" class="b3-ritual-log">
            <div class="b3-log-line" data-step="0">&gt; 執行高維冷儲存排程壓縮（v4.2 唯讀封存）...</div>
            <div class="b3-log-line" data-step="1">&gt; 系統異常誤報覆核紀錄：<span class="b3-log-val">${esc(dismissedText)}</span></div>
            <div class="b3-log-line" data-step="2">&gt; 壓縮故障技術組回執：<span class="b3-log-val cyan">${esc(receiptText)}</span></div>
            <div class="b3-log-line" data-step="3">&gt; S12 實體殘留狀態：<span class="b3-log-val">${esc(s12ResidueText)}</span></div>
          </div>

          <div id="b3SummaryCard" class="b3-summary-freeze">
            <div class="b3-summary-block">
              <div class="b3-summary-head">
                <span class="mono" style="color:var(--amber);">#7742 陳建明</span>
                <span class="mono" style="color:var(--ink-dim);">39 字唯讀摘要</span>
              </div>
              <p class="official-quote">${esc(OFFICIAL_SUMMARIES.MAIN.text)}</p>
            </div>

            ${isDual ? `
              <div class="b3-summary-divider"></div>
              <div class="b3-summary-block">
                <div class="b3-summary-head">
                  <span class="mono" style="color:var(--cyan);">#8104 許珮君</span>
                  <span class="mono" style="color:var(--ink-dim);">40 字唯讀摘要</span>
                </div>
                <p class="official-quote">${esc(peijunSummaryText)}</p>
              </div>` : ''}

            <div class="b3-summary-meta mono">${finalMetaLine}</div>
          </div>
        </div>

        <div class="btn-row" style="padding-top:12px; border-top:1px solid var(--border);">
          <button id="returnTerminalBtn" type="button" class="btn-primary">
            [ ↩ 返回終端機繼續檢視 ]
          </button>
          <button id="fullResetBtn" type="button" class="tool-btn" style="padding:11px 14px;">
            [ 重新啟動觀測階段 ]
          </button>
        </div>
      </div>

      <div class="endgame-right fade-up">
        <div class="b3-right-stack">
          <div class="row-between" style="flex-wrap:wrap; gap:8px;">
            <div>
              <div class="mono" style="font-size:11px; color:var(--amber); letter-spacing:0.08em;">DUAL-AXIS TOPOLOGY // 1986–2026 雙軸時間軸拓樸星圖</div>
              <h2 style="margin:4px 0 0; font-size:20px; color:#fff;">時空節點與跨磁區拓樸</h2>
            </div>
            <div class="b3-legend mono">
              <span><i class="lg-dot read"></i>已展開</span>
              <span><i class="lg-dot unread"></i>未展開</span>
              <span><i class="lg-dot bug"></i>已剝離修補檔</span>
            </div>
          </div>

          <div class="b3-swipe-hint mono">[ ← 左右滑動檢視 1986–2026 完整時間軸，點擊節點可檢視詳情 → ]</div>
          <div class="svg-map-wrap b3-map-wrap">
            ${buildDualStarMapSVG()}
          </div>

          <div id="b3InspectorBar" class="b3-inspector-bar mono" aria-live="polite">
            [ 移入或點選星圖節點／拓樸弧線，檢視該封包之客觀時空座標 ]
          </div>
        </div>

        <div class="mono" style="font-size:11px; color:var(--ink-dim); border-top:1px solid var(--border); padding-top:12px;">
          ※ 本星圖僅呈現 1986–2026 磁區時間座標與跨檔封包拓樸關聯。
        </div>
      </div>`;

    /* 1.5–1.8 秒俐落歸檔儀式動畫與克制音效 */
    audio.playArchiveResonance();
    const stepDelays = [120, 480, 860, 1220];
    stepDelays.forEach((ms, idx) => {
      const t = setTimeout(() => {
        const line = el.viewEndgame.querySelector(`.b3-log-line[data-step="${idx}"]`);
        if (line) line.classList.add('shown');
        audio.playStarTick(520 + idx * 75);
      }, ms);
      state.endgameTimers.push(t);
    });
    const tCard = setTimeout(() => {
      const card = document.getElementById('b3SummaryCard');
      if (card) card.classList.add('shown');
      audio.playStarTick(780);
    }, 1580);
    state.endgameTimers.push(tCard);

    /* 星圖節點與弧線互動檢視欄 */
    const inspectorBar = document.getElementById('b3InspectorBar');
    const setInspector = (text, accent = '') => {
      if (!inspectorBar) return;
      inspectorBar.textContent = text;
      inspectorBar.className = `b3-inspector-bar mono ${accent}`;
    };

    const inspectNode = (g, playSound = false) => {
      const id = g.getAttribute('data-node-id');
      const isRead = g.getAttribute('data-node-read') === '1';
      el.viewEndgame.querySelectorAll('.star-node-group.is-active, .star-arc-group.is-active').forEach(n => n.classList.remove('is-active'));
      g.classList.add('is-active');
      if (playSound) audio.playStarTick(isRead ? 720 : 440);
      if (!isRead) {
        setInspector('[ 未展開｜已依排程直接壓縮 ]', 'is-dim');
        return;
      }
      const s = getSlice(id);
      if (!s) return;
      const bugSuffix = state.strippedBugs.has(s.id) ? '｜修補檔已剝離' : '';
      setInspector(`[ ${s.id}｜${s.yearLabel}｜${s.title}｜${s.location}${bugSuffix} ]`, s.isPeijun ? 'is-cyan' : 'is-amber');
    };

    const inspectArc = (g, playSound = false) => {
      const detail = g.getAttribute('data-arc-detail') || '';
      el.viewEndgame.querySelectorAll('.star-node-group.is-active, .star-arc-group.is-active').forEach(n => n.classList.remove('is-active'));
      g.classList.add('is-active');
      if (playSound) audio.playStarTick(640);
      setInspector(`[ 拓樸連線｜${detail} ]`, 'is-cyan');
    };

    el.viewEndgame.querySelectorAll('.star-node-group').forEach(g => {
      g.addEventListener('mouseenter', () => inspectNode(g, false));
      g.addEventListener('focus', () => inspectNode(g, false));
      g.addEventListener('click', () => inspectNode(g, true));
    });

    el.viewEndgame.querySelectorAll('.star-arc-group').forEach(g => {
      g.addEventListener('mouseenter', () => inspectArc(g, false));
      g.addEventListener('focus', () => inspectArc(g, false));
      g.addEventListener('click', () => inspectArc(g, true));
    });

    /* 底部兩顆低調按鈕 */
    const returnBtn = document.getElementById('returnTerminalBtn');
    if (returnBtn) returnBtn.addEventListener('click', returnFromEndgame);

    const resetBtn = document.getElementById('fullResetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        clearS12Timer();
        clearTrnMemoTimer();
        clearEndgameTimers();
        hideColleagueMemo();
        audio.cutAmbient(false);
        audio.playClick(500, 0.025, 0.026);
        state = createState(null);
        syncS12DevBar();
        el.pledgeCheckbox.checked = false;
        el.startTrainingBtn.disabled = true;
        el.decoyFeedback.textContent = '';
        el.appShell.classList.add('hidden');
        el.viewEndgame.classList.add('hidden');
        el.viewLogin.classList.remove('hidden');
      });
    }
  }

  /* ===================================================================
     10. 全域渲染與事件初始化
     =================================================================== */
  function renderAll() {
    renderTopBar();
    renderLeftColumn();
    renderViewport();
  }

  renderNotices();

  /* 登入畫面事件 */
  el.pledgeCheckbox.addEventListener('change', () => {
    audio.playClick(640, 0.02, 0.024);
    el.startTrainingBtn.disabled = !el.pledgeCheckbox.checked;
  });
  el.startTrainingBtn.addEventListener('click', () => {
    if (!el.pledgeCheckbox.checked) return;
    enterTrainingMode();
  });
  el.decoyUnlockBtn.addEventListener('click', () => {
    audio.playDeny();
    el.decoyFeedback.textContent = '權限不足（需總部副處長以上層級實體憑證）';
  });
  el.skipTrainingBtn.addEventListener('click', () => {
    enterMainMode('已略過入職測試，直接載入正式工單 #7742 陳建明');
  });

  /* 頂部列事件 */
  el.readonlyPillBtn.addEventListener('click', () => {
    audio.playDeny();
    showToast('權限鎖定：唯讀封存模式僅供展開抽樣，無法修改主檔摘要或歸檔排程。');
  });
  el.noticesBtn.addEventListener('click', () => {
    audio.playClick(660, 0.022, 0.024);
    el.noticesModal.classList.remove('hidden');
  });
  el.closeNoticesBtn.addEventListener('click', () => {
    audio.playClick(540, 0.02, 0.022);
    el.noticesModal.classList.add('hidden');
  });
  el.noticesModal.addEventListener('click', (e) => {
    if (e.target === el.noticesModal) el.noticesModal.classList.add('hidden');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !el.noticesModal.classList.contains('hidden')) {
      el.noticesModal.classList.add('hidden');
      return;
    }
    const targetTag = (e.target && e.target.tagName) || '';
    const isTyping = targetTag === 'INPUT' || targetTag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
    if (!isTyping && e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'D' || e.key === 'd')) {
      e.preventDefault();
      state.debugHotspotMode = !state.debugHotspotMode;
      if (!state.debugHotspotMode) {
        state.debugS12Branch = null;
        state.debugS12Washers = null;
      }
      audio.playClick(state.debugHotspotMode ? 900 : 420, 0.024, 0.025);
      showToast(state.debugHotspotMode ? '已開啟熱點對位除錯模式（Shift + D 關閉）' : '已關閉熱點對位除錯模式');
      if (state.viewportState === 'runtime') {
        const slice = getSlice(state.selectedSliceId);
        if (slice) renderRuntimeViewport(slice);
      }
      syncS12DevBar();
    }
  });

  /* 同事備忘引導按鈕事件 */
  el.dismissMemoBtn.addEventListener('click', () => {
    audio.playClick(500, 0.02, 0.02);
    hideColleagueMemo();
  });
  el.memoOpenRawBtn.addEventListener('click', () => {
    if (state.mode !== 'training' || state.viewportState !== 'runtime') return;
    audio.playClick(840, 0.025, 0.028);
    state.rawInspectMode = true;
    hideColleagueMemo();
    const slice = getSlice('TRN01');
    renderRuntimeViewport(slice);
    const sp = document.getElementById('suspectProbe');
    if (sp) sp.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  el.audioBtn.addEventListener('click', () => {
    const next = !audio.enabled;
    audio.setEnabled(next);
    el.audioBtn.textContent = next ? '[ 音效：開 ]' : '[ 音效：關 ]';
    if (next) {
      audio.playClick(700, 0.022, 0.025);
      if (state.viewportState === 'runtime') {
        const s = getSlice(state.selectedSliceId);
        if (s) audio.startAmbient(s.ambientType);
      }
    }
  });

  el.endgameBtn.addEventListener('click', () => {
    if (state.mode === 'endgame') {
      returnFromEndgame();
    } else if (state.unfoldHistory.length >= 1 || state.quota <= 0) {
      enterEndgame();
    }
  });

  /* 檢索表單事件 */
  el.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch(el.searchInput.value);
  });
  el.resetSearchBtn.addEventListener('click', () => {
    audio.playClick(520, 0.02, 0.022);
    state.searchQuery = '';
    state.searchHits = null;
    el.searchInput.value = '';
    renderLeftColumn();
  });

  /* 雙檔案切換頁籤事件（#7742 陳建明 ／ #8104 許珮君） */
  if (el.archiveTabs) {
    el.archiveTabs.querySelectorAll('[data-archive-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const archiveId = btn.getAttribute('data-archive-id');
        if (archiveId) switchArchive(archiveId);
      });
    });
  }

  /* 全域音訊安全回收：放開指標、切換視窗或鎖定手機螢幕時立即切斷拉桿與環境底噪 */
  window.addEventListener('pointerup', () => audio.stopDragHum(false));
  window.addEventListener('pointercancel', () => audio.stopDragHum(true));
  window.addEventListener('blur', () => audio.stopDragHum(true));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      audio.stopDragHum(true);
      audio.cutAmbient(false);
    }
  });
})();
