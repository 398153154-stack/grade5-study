import {
  getState, getTodayStats, getTotalStats, recordAttempt,
  removeMistake, clearMistakes, togglePoemMastered,
  updateSetting, exportProgressJSON, importProgressJSON, resetAllProgress
} from './storage.js';
import { MATH_TOPICS, generateSession, generateFinalMix, checkMathAnswer } from './math-engine.js';
import { POEMS, VOCABULARY, CN_QUIZZES, READING_PASSAGES, WRITING_CHECKLIST } from './data-chinese.js';
import { speak, speakSequence, stopSpeaking, isSpeechSupported } from './speech.js';
import { attachDrawingCanvas } from './canvas.js';

const mainEl = document.getElementById('main-content');
const toastEl = document.getElementById('toast');
const printArea = document.getElementById('print-area');

let currentView = 'home';
let mathSem = '5a';
let cnTab = 'poems'; // poems | dictation | quiz | reading
let cnSem = '5a';
let mistakeFilter = 'all';

// Active transient handles to clean up on navigation
let activeCanvases = [];
let stopSpeechSeq = null;
let session = null; // active math or cn quiz session
let activePoemId = null;
let poemMaskedSet = new Set();
let poemMode = 'recite'; // recite | fill
let dictQueue = [];
let dictIdx = 0;
let dictRevealed = false;
let dictShowHint = false;
let dictHidePinyin = false;
let activeReadingIdx = 0;
let writingChecks = new Set();

function cleanup() {
  stopSpeaking();
  if (stopSpeechSeq) {
    stopSpeechSeq();
    stopSpeechSeq = null;
  }
  activeCanvases.forEach((c) => c?.destroy?.());
  activeCanvases = [];
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function syncChrome() {
  const st = getState();
  document.body.classList.toggle('eye-care', !!st.settings.eyeCare);
  document.getElementById('nav-streak').textContent = st.streak || 0;
  document.getElementById('nav-stars').textContent = st.stars || 0;
  const badge = document.getElementById('mistake-badge');
  const mCount = st.mistakes.length;
  badge.textContent = mCount > 99 ? '99+' : String(mCount);
  badge.classList.toggle('hidden', mCount === 0);

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === currentView);
  });
}

function navigate(view) {
  cleanup();
  currentView = view;
  session = null;
  activePoemId = null;
  syncChrome();
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function topicAcc(topicId) {
  const st = getState().topicStats[topicId];
  if (!st || !st.done) return null;
  return { done: st.done, acc: Math.round((st.correct / st.done) * 100) };
}

function render() {
  syncChrome();
  if (session) {
    renderSession();
    return;
  }
  switch (currentView) {
    case 'home': renderHome(); break;
    case 'math': renderMathHub(); break;
    case 'chinese': renderChineseHub(); break;
    case 'mistakes': renderMistakes(); break;
    case 'parent': renderParent(); break;
    default: renderHome();
  }
}

// ==================== HOME ====================
function renderHome() {
  const st = getState();
  const today = getTodayStats();
  const total = getTotalStats();
  const goal = st.settings.dailyGoal || 15;
  const pct = Math.min(100, Math.round((today.done / goal) * 100));
  const masteredCount = st.masteredPoems.length;

  mainEl.innerHTML = `
    <div class="hero-banner">
      <div>
        <h1>你好，五年级小同学 👋</h1>
        <p>嘉兴 · 统编版语文 + 人教版数学｜无广告离线可用，支持 Apple Pencil 草稿与听写</p>
      </div>
      <div class="hero-goal">
        <div class="hero-goal-top">
          <span>今日学习目标</span>
          <span>${today.done} / ${goal} 题</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
        <div style="font-size:12px;opacity:.85;margin-top:6px;">
          ${pct >= 100 ? '🎉 今日目标已达成，太棒了！' : `再完成 ${goal - today.done} 题就完成今天打卡啦`}
        </div>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-card">
        <span class="label">累计刷题</span>
        <span class="val">${total.done}</span>
      </div>
      <div class="stat-card">
        <span class="label">综合正确率</span>
        <span class="val" style="color:var(--ok)">${total.done ? total.acc + '%' : '--'}</span>
      </div>
      <div class="stat-card">
        <span class="label">已背会古诗</span>
        <span class="val" style="color:var(--cn)">${masteredCount} / ${POEMS.length}</span>
      </div>
      <div class="stat-card">
        <span class="label">待消灭错题</span>
        <span class="val" style="color:${st.mistakes.length ? 'var(--danger)' : 'var(--ok)'}">${st.mistakes.length}</span>
      </div>
    </div>

    <h2 class="section-title">快速开始 <span class="tag-pill">五上期末 · 五下预习</span></h2>
    <div class="quick-grid">
      <button class="quick-card math" id="qk-math-mix">
        <div class="quick-ico">📐</div>
        <div>
          <h3>五上数学期末综合 10 题</h3>
          <p>覆盖小数乘除、简易方程、多边形面积（带图示）、植树问题，附手写草稿板。</p>
        </div>
      </button>

      <button class="quick-card cn" id="qk-cn-dict">
        <div class="quick-ico">✍️</div>
        <div>
          <h3>语音听写 & 田字格写词</h3>
          <p>统编版高频易错词语，iPad 自动报读两遍，支持手写默写与易错笔画提醒。</p>
        </div>
      </button>

      <button class="quick-card amber" id="qk-cn-poem">
        <div class="quick-ico">📜</div>
        <div>
          <h3>古诗文遮字背诵与默写</h3>
          <p>五上 8 首 + 五下 10 首必背古诗词，逐句点击掀开、朗读高亮、挖空自测。</p>
        </div>
      </button>

      <button class="quick-card danger" id="qk-mistakes">
        <div class="quick-ico">📌</div>
        <div>
          <h3>消灭错题本（${st.mistakes.length} 题）</h3>
          <p>自动收集语数错题，点击重做或标记掌握，考前只看薄弱点。</p>
        </div>
      </button>
    </div>

    <h2 class="section-title">学习小贴士</h2>
    <div class="card" style="display:flex;gap:18px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
      <div style="font-size:14.5px;color:var(--text-muted);max-width:680px;">
        💡 <strong>iPad 全屏使用小技巧：</strong>在 Safari 打开本页面后，点击右上角 <strong>分享图标</strong> → <strong>“添加到主屏幕”</strong>，以后就像原生 App 一样一键打开，横屏做数学题还能一边看题一边在右侧草稿板演算！
      </div>
      <button class="btn btn-soft btn-sm" id="qk-print">🖨️ 打印期末练习单</button>
    </div>
  `;

  document.getElementById('qk-math-mix').onclick = () => startMathMix('5a', 10);
  document.getElementById('qk-cn-dict').onclick = () => {
    cnTab = 'dictation';
    cnSem = '5a';
    dictQueue = [];
    navigate('chinese');
  };
  document.getElementById('qk-cn-poem').onclick = () => {
    cnTab = 'poems';
    navigate('chinese');
  };
  document.getElementById('qk-mistakes').onclick = () => navigate('mistakes');
  document.getElementById('qk-print').onclick = () => navigate('parent');
}

// ==================== MATH HUB ====================
function renderMathHub() {
  const topics = MATH_TOPICS.filter((t) => mathSem === 'all' || t.semester === mathSem);

  mainEl.innerHTML = `
    <div class="page-header">
      <div>
        <h1>📐 数学 · 人教版五年级</h1>
        <p>无限动态出题 + SVG 几何示意图 + Apple Pencil 草稿板 + 分步解析</p>
      </div>
      <div class="seg-tabs">
        <button class="seg-btn ${mathSem === '5a' ? 'active' : ''}" data-sem="5a">五上（期末重点）</button>
        <button class="seg-btn ${mathSem === '5b' ? 'active' : ''}" data-sem="5b">五下（预习衔接）</button>
        <button class="seg-btn ${mathSem === 'all' ? 'active' : ''}" data-sem="all">全部单元</button>
      </div>
    </div>

    <div class="card" style="background:linear-gradient(120deg,#EBF2FC,#F8FAFF);border-color:#C7DBF7;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:18px;">
      <div>
        <strong style="font-size:17px;color:var(--math-dark);">🎯 综合模拟小测（${mathSem === '5b' ? '五下' : mathSem === 'all' ? '上下册混合' : '五上期末'}）</strong>
        <p style="margin:3px 0 0;font-size:13.5px;color:var(--text-muted);">随机抽取 10 道不同单元题型，自动计时判分并生成错题解析。</p>
      </div>
      <button class="btn btn-math" id="btn-math-mix">开始 10 题小测</button>
    </div>

    <div class="topic-grid">
      ${topics.map((t) => {
        const stat = topicAcc(t.id);
        return `
          <button class="topic-card" data-topic="${t.id}">
            <div class="topic-card-top">
              <span class="unit-tag">${t.semester === '5a' ? '五上' : '五下'} · ${t.unit}</span>
              ${stat ? `<span style="font-size:12.5px;font-weight:700;color:${stat.acc >= 80 ? 'var(--ok)' : 'var(--amber)'}">正确率 ${stat.acc}%</span>` : '<span style="font-size:12px;color:var(--text-muted)">待练习</span>'}
            </div>
            <h3>${t.name}</h3>
            <p>${t.desc}</p>
            <div class="topic-meta">
              <span>${stat ? `已练 ${stat.done} 题` : '每组 8 题 · 含草稿板'}</span>
              <strong style="color:var(--math)">开始 →</strong>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;

  mainEl.querySelectorAll('[data-sem]').forEach((btn) => {
    btn.onclick = () => {
      mathSem = btn.dataset.sem;
      renderMathHub();
    };
  });
  document.getElementById('btn-math-mix').onclick = () => startMathMix(mathSem, 10);
  mainEl.querySelectorAll('[data-topic]').forEach((btn) => {
    btn.onclick = () => startMathTopic(btn.dataset.topic, 8);
  });
}

function startMathTopic(topicId, count = 8) {
  const topic = MATH_TOPICS.find((t) => t.id === topicId);
  if (!topic) return;
  const items = generateSession(topicId, count);
  session = {
    subject: 'math',
    title: `${topic.semester === '5a' ? '五上' : '五下'} · ${topic.name}`,
    items,
    idx: 0,
    correct: 0,
    inputVal: '',
    selectedOpt: null,
    checked: false,
    isCorrect: false,
    showHint: false,
    startedAt: Date.now(),
    returnView: 'math'
  };
  render();
}

function startMathMix(sem = '5a', count = 10) {
  const items = generateFinalMix(sem, count);
  session = {
    subject: 'math',
    title: `${sem === '5b' ? '五下' : sem === 'all' ? '五年级综合' : '五上期末'}数学小测`,
    items,
    idx: 0,
    correct: 0,
    inputVal: '',
    selectedOpt: null,
    checked: false,
    isCorrect: false,
    showHint: false,
    startedAt: Date.now(),
    returnView: 'math'
  };
  render();
}

function startCnQuiz(sem = '5a') {
  const pool = CN_QUIZZES.filter((q) => sem === 'all' || q.semester === sem);
  const items = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(10, pool.length)).map((q) => ({
    subject: 'chinese',
    topicId: `cn-quiz-${q.type}`,
    topicName: `语文 · ${q.type}`,
    inputType: 'choice',
    prompt: q.prompt,
    options: [...q.options],
    answer: q.answer,
    explanation: q.explanation,
    hint: `考点提示：本题考察「${q.type}」，请结合语境和课本记忆仔细辨析。`
  }));
  session = {
    subject: 'chinese',
    title: `语文综合闯关（${sem === '5b' ? '五下' : sem === 'all' ? '全册' : '五上'}）`,
    items,
    idx: 0,
    correct: 0,
    inputVal: '',
    selectedOpt: null,
    checked: false,
    isCorrect: false,
    showHint: false,
    startedAt: Date.now(),
    returnView: 'chinese'
  };
  render();
}

// ==================== PRACTICE SESSION ====================
function renderSession() {
  cleanup();
  const s = session;
  if (s.idx >= s.items.length) {
    renderSessionSummary();
    return;
  }
  const q = s.items[s.idx];
  const pct = Math.round((s.idx / s.items.length) * 100);
  const isMath = s.subject === 'math';
  const isKeypad = q.inputType === 'keypad';

  mainEl.innerHTML = `
    <div class="practice-bar">
      <button class="btn btn-soft btn-sm" id="sess-exit">← 返回</button>
      <div style="font-weight:700;font-size:15.5px;">${escapeHtml(s.title)}</div>
      <div class="practice-progress-wrap">
        <div class="label">
          <span>第 ${s.idx + 1} / ${s.items.length} 题</span>
          <span>答对 ${s.correct} 题</span>
        </div>
        <div class="progress-track dark ${isMath ? '' : 'cn'}">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>
    </div>

    <div class="split-workspace ${isMath ? '' : 'single'}">
      <div class="question-card">
        <div class="q-meta">
          <span class="unit-tag ${isMath ? '' : 'cn'}">${escapeHtml(q.topicName)}</span>
          <div style="display:flex;gap:8px;">
            ${isSpeechSupported() ? `<button class="btn btn-soft btn-sm" id="q-speak">🔊 读题</button>` : ''}
            <button class="btn btn-soft btn-sm" id="q-hint">💡 提示</button>
          </div>
        </div>

        <div class="q-prompt ${q.isExpr ? 'math-expr' : ''}">${escapeHtml(q.prompt)}</div>
        ${q.diagram ? `<div class="q-diagram">${q.diagram}</div>` : ''}

        ${isKeypad ? `
          <div class="q-answer-display">
            <div class="answer-box ${s.checked ? (s.isCorrect ? 'ok' : 'err') : 'focused'}">
              <span>${escapeHtml(s.inputVal) || '<span style="color:#A0AEC0;font-weight:500;font-size:18px;">用下方键盘输入答案</span>'}</span>
              ${q.unit ? `<span class="answer-unit">${escapeHtml(q.unit)}</span>` : ''}
            </div>
          </div>
          <div class="keypad">
            ${['7', '8', '9', '/', '4', '5', '6', '.', '1', '2', '3', '-'].map((k) =>
              `<button class="key-btn ${'/.'.includes(k) || k === '-' ? 'op' : ''}" data-key="${k}" ${s.checked ? 'disabled' : ''}>${k}</button>`
            ).join('')}
            <button class="key-btn" data-key="0" ${s.checked ? 'disabled' : ''}>0</button>
            <button class="key-btn del" data-key="DEL" ${s.checked ? 'disabled' : ''}>⌫</button>
            <button class="key-btn submit" id="btn-check" ${s.checked ? 'disabled' : ''}>提交答案</button>
          </div>
        ` : `
          <div class="options-grid ${q.options.some((o) => o.length > 10) ? 'col1' : ''}">
            ${q.options.map((opt, i) => {
              let cls = isMath ? '' : 'cn';
              if (s.checked) {
                if (opt === q.answer) cls += ' correct';
                else if (opt === s.selectedOpt) cls += ' wrong';
              } else if (opt === s.selectedOpt) {
                cls += ' selected';
              }
              return `
                <button class="opt-btn ${cls}" data-opt-idx="${i}" ${s.checked ? 'disabled' : ''}>
                  <span class="opt-key">${'ABCD'[i]}</span>
                  <span>${escapeHtml(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}

        ${s.showHint && !s.checked ? `
          <div class="feedback-box hint">
            <h4>💡 解题提示</h4>
            <div>${escapeHtml(q.hint || '认真审题，注意关键词和单位哦。')}</div>
          </div>
        ` : ''}

        ${s.checked ? `
          <div class="feedback-box ${s.isCorrect ? 'ok' : 'err'}">
            <h4>${s.isCorrect ? '✅ 回答正确！+2⭐' : `❌ 再看看哦，正确答案是：${escapeHtml(q.answer)}`}</h4>
            <div style="white-space:pre-line;">${escapeHtml(q.explanation || '')}</div>
          </div>
          <div class="q-actions">
            <button class="btn ${isMath ? 'btn-math' : 'btn-primary'} btn-lg" id="btn-next">
              ${s.idx + 1 < s.items.length ? '下一题 →' : '查看本组成绩 🎉'}
            </button>
          </div>
        ` : ''}
      </div>

      ${isMath ? `
        <div class="scratchpad-card">
          <div class="pad-toolbar">
            <span class="pad-title">✏️ 草稿演算板（手指 / Apple Pencil）</span>
            <div class="pad-tools">
              <button class="color-dot active" data-pen="#1F2933" style="background:#1F2933" title="黑笔"></button>
              <button class="color-dot" data-pen="#2D5DA1" style="background:#2D5DA1" title="蓝笔"></button>
              <button class="color-dot" data-pen="#C53030" style="background:#C53030" title="红笔"></button>
              <button class="btn btn-soft btn-sm" id="pad-eraser">橡皮</button>
              <button class="btn btn-soft btn-sm" id="pad-undo">撤销</button>
              <button class="btn btn-danger-soft btn-sm" id="pad-clear">清空</button>
            </div>
          </div>
          <div class="canvas-wrap">
            <canvas class="draw-canvas" id="math-scratchpad"></canvas>
          </div>
        </div>
      ` : ''}
    </div>
  `;

  document.getElementById('sess-exit').onclick = () => {
    const ret = s.returnView;
    session = null;
    navigate(ret);
  };
  document.getElementById('q-hint').onclick = () => {
    s.showHint = !s.showHint;
    renderSession();
  };
  const spBtn = document.getElementById('q-speak');
  if (spBtn) {
    spBtn.onclick = () => speak(q.prompt.replace(/\n/g, '，'), { rate: getState().settings.speechRate });
  }

  // Keypad handlers
  if (isKeypad) {
    mainEl.querySelectorAll('[data-key]').forEach((btn) => {
      btn.onclick = () => {
        const k = btn.dataset.key;
        if (k === 'DEL') {
          s.inputVal = s.inputVal.slice(0, -1);
        } else if (s.inputVal.length < 14) {
          if (k === '/' && s.inputVal.includes('/')) return;
          if (k === '.' && s.inputVal.includes('.')) return;
          s.inputVal += k;
        }
        renderSession();
      };
    });
    const checkBtn = document.getElementById('btn-check');
    if (checkBtn) {
      checkBtn.onclick = () => submitCurrentAnswer(s.inputVal);
    }
  } else {
    mainEl.querySelectorAll('[data-opt-idx]').forEach((btn) => {
      btn.onclick = () => {
        if (s.checked) return;
        const opt = q.options[Number(btn.dataset.optIdx)];
        s.selectedOpt = opt;
        submitCurrentAnswer(opt);
      };
    });
  }

  const nextBtn = document.getElementById('btn-next');
  if (nextBtn) {
    nextBtn.onclick = () => {
      s.idx += 1;
      s.inputVal = '';
      s.selectedOpt = null;
      s.checked = false;
      s.isCorrect = false;
      s.showHint = false;
      renderSession();
    };
  }

  // Attach scratchpad canvas
  if (isMath) {
    const padCanvas = document.getElementById('math-scratchpad');
    const pad = attachDrawingCanvas(padCanvas, { color: '#1F2933', lineWidth: 3 });
    activeCanvases.push(pad);

    mainEl.querySelectorAll('[data-pen]').forEach((dot) => {
      dot.onclick = () => {
        mainEl.querySelectorAll('[data-pen]').forEach((d) => d.classList.remove('active'));
        dot.classList.add('active');
        pad.setColor(dot.dataset.pen);
        document.getElementById('pad-eraser').classList.remove('btn-math');
      };
    });
    document.getElementById('pad-eraser').onclick = (e) => {
      const btn = e.currentTarget;
      const isOn = btn.classList.toggle('btn-math');
      pad.setEraser(isOn);
    };
    document.getElementById('pad-undo').onclick = () => pad.undo();
    document.getElementById('pad-clear').onclick = () => pad.clear();
  }
}

function submitCurrentAnswer(val) {
  const s = session;
  const q = s.items[s.idx];
  if (!String(val ?? '').trim()) {
    showToast('先输入或选择答案哦');
    return;
  }
  const ok = s.subject === 'math'
    ? checkMathAnswer(val, q)
    : String(val).trim() === String(q.answer).trim();
  s.checked = true;
  s.isCorrect = ok;
  if (ok) s.correct += 1;

  recordAttempt({
    subject: s.subject,
    topicId: q.topicId,
    topicName: q.topicName,
    prompt: q.prompt,
    answer: q.answer,
    userAnswer: val,
    explanation: q.explanation,
    isCorrect: ok
  });
  syncChrome();
  renderSession();
}

function renderSessionSummary() {
  const s = session;
  const total = s.items.length;
  const acc = Math.round((s.correct / total) * 100);
  const secs = Math.max(1, Math.round((Date.now() - s.startedAt) / 1000));
  const mm = Math.floor(secs / 60);
  const ss = secs % 60;

  mainEl.innerHTML = `
    <div class="card summary-card">
      <div style="font-size:52px;">${acc >= 90 ? '🏆' : acc >= 70 ? '🎉' : '💪'}</div>
      <h2 style="margin:6px 0 0;">${escapeHtml(s.title)} · 完成！</h2>
      <div class="summary-score">${acc}%</div>
      <p style="color:var(--text-muted);margin:0 0 20px;">
        答对 <strong>${s.correct}</strong> / ${total} 题 · 用时 ${mm > 0 ? `${mm} 分 ` : ''}${ss} 秒 · 获得 <strong>+${s.correct * 2}⭐</strong>
      </p>
      <div style="font-size:14.5px;background:var(--bg-soft);border-radius:14px;padding:12px 16px;margin-bottom:22px;">
        ${acc === 100 ? '满分通关！知识点掌握得很扎实！' : acc >= 80 ? '表现非常棒，错题已自动收进错题本，复习一下就稳了。' : '别灰心，先去错题本看解析弄懂思路，再练一组肯定进步！'}
      </div>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;">
        <button class="btn btn-outline" id="sum-mistakes">📌 查看错题本</button>
        <button class="btn ${s.subject === 'math' ? 'btn-math' : 'btn-primary'}" id="sum-back">返回继续学习</button>
      </div>
    </div>
  `;

  document.getElementById('sum-mistakes').onclick = () => navigate('mistakes');
  document.getElementById('sum-back').onclick = () => navigate(s.returnView);
}

// ==================== CHINESE HUB ====================
function renderChineseHub() {
  cleanup();
  mainEl.innerHTML = `
    <div class="page-header">
      <div>
        <h1>📖 语文 · 统编版五年级</h1>
        <p>古诗遮字背诵与挖空默写 · 语音报听写 + 田字格 · 阅读理解与习作加油站</p>
      </div>
      <div class="seg-tabs">
        <button class="seg-btn ${cnTab === 'poems' ? 'active' : ''}" data-cntab="poems">古诗文</button>
        <button class="seg-btn ${cnTab === 'dictation' ? 'active' : ''}" data-cntab="dictation">听写/字词</button>
        <button class="seg-btn ${cnTab === 'quiz' ? 'active' : ''}" data-cntab="quiz">综合闯关</button>
        <button class="seg-btn ${cnTab === 'reading' ? 'active' : ''}" data-cntab="reading">阅读与写作</button>
      </div>
    </div>
    <div id="cn-body"></div>
  `;

  mainEl.querySelectorAll('[data-cntab]').forEach((b) => {
    b.onclick = () => {
      cnTab = b.dataset.cntab;
      activePoemId = null;
      renderChineseHub();
    };
  });

  const body = document.getElementById('cn-body');
  if (cnTab === 'poems') {
    if (activePoemId) renderPoemDetail(body);
    else renderPoemsList(body);
  } else if (cnTab === 'dictation') {
    renderDictation(body);
  } else if (cnTab === 'quiz') {
    renderCnQuizHub(body);
  } else {
    renderReadingAndWriting(body);
  }
}

function renderPoemsList(container) {
  const st = getState();
  const list = POEMS.filter((p) => cnSem === 'all' || p.semester === cnSem);
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
      <div class="seg-tabs">
        <button class="seg-btn ${cnSem === '5a' ? 'active' : ''}" data-cnsem="5a">五上（8 首）</button>
        <button class="seg-btn ${cnSem === '5b' ? 'active' : ''}" data-cnsem="5b">五下（10 首）</button>
        <button class="seg-btn ${cnSem === 'all' ? 'active' : ''}" data-cnsem="all">全部（18 首）</button>
      </div>
      <span style="font-size:13.5px;color:var(--text-muted);">已打卡背会：<strong>${st.masteredPoems.length}</strong> / ${POEMS.length} 首</span>
    </div>
    <div class="topic-grid">
      ${list.map((p) => {
        const done = st.masteredPoems.includes(p.id);
        return `
          <button class="topic-card cn" data-poem="${p.id}">
            <div class="topic-card-top">
              <span class="unit-tag cn">${p.semester === '5a' ? '五上' : '五下'} · ${p.unit}</span>
              ${done ? '<span class="unit-tag amber">✓ 已背会</span>' : ''}
            </div>
            <h3 style="font-family:'Kaiti SC','STKaiti',serif;font-size:21px;">《${p.title}》</h3>
            <p>[${p.dynasty}] ${p.author} · ${p.lines[0]}</p>
            <div class="topic-meta">
              <span>遮字背诵 · 朗读 · 默写</span>
              <strong style="color:var(--cn)">打开 →</strong>
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;

  container.querySelectorAll('[data-cnsem]').forEach((b) => {
    b.onclick = () => {
      cnSem = b.dataset.cnsem;
      renderPoemsList(container);
    };
  });
  container.querySelectorAll('[data-poem]').forEach((b) => {
    b.onclick = () => {
      activePoemId = b.dataset.poem;
      poemMaskedSet = new Set();
      poemMode = 'recite';
      renderPoemDetail(container);
    };
  });
}

function renderPoemDetail(container) {
  const poem = POEMS.find((p) => p.id === activePoemId);
  if (!poem) return;
  const mastered = getState().masteredPoems.includes(poem.id);

  let fillQuizHtml = '';
  let fillCorrectLine = '';
  let fillOpts = [];
  let fillIdx = 0;

  if (poemMode === 'fill') {
    fillIdx = Math.floor(Math.random() * poem.lines.length);
    fillCorrectLine = poem.lines[fillIdx];
    const distractors = POEMS
      .filter((p) => p.id !== poem.id)
      .flatMap((p) => p.lines)
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);
    fillOpts = [fillCorrectLine, ...distractors].sort(() => Math.random() - 0.5);
    fillQuizHtml = `
      <div style="margin-top:18px;text-align:left;">
        <div style="font-size:14.5px;color:var(--text-muted);margin-bottom:8px;">请选择横线处正确的诗句：</div>
        <div class="options-grid col1">
          ${fillOpts.map((opt, i) => `
            <button class="opt-btn cn" data-fill-opt="${i}">
              <span class="opt-key">${'ABCD'[i]}</span>
              <span style="font-family:'Kaiti SC','STKaiti',serif;font-size:20px;">${escapeHtml(opt)}</span>
            </button>
          `).join('')}
        </div>
        <div id="poem-fill-feedback"></div>
      </div>
    `;
  }

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      <button class="btn btn-soft btn-sm" id="poem-back">← 返回目录</button>
      <div class="seg-tabs">
        <button class="seg-btn ${poemMode === 'recite' ? 'active' : ''}" id="pm-recite">朗读 & 遮字背诵</button>
        <button class="seg-btn ${poemMode === 'fill' ? 'active' : ''}" id="pm-fill">挖空默写测验</button>
      </div>
      <button class="btn ${mastered ? 'btn-amber' : 'btn-outline'} btn-sm" id="pm-master">
        ${mastered ? '★ 已背会' : '☆ 打卡背会'}
      </button>
    </div>

    <div class="poem-sheet">
      <div class="unit-tag cn" style="display:inline-block;margin-bottom:8px;">${poem.semester === '5a' ? '五上' : '五下'} · ${poem.unit}</div>
      <h2 class="poem-title">${poem.title}</h2>
      <div class="poem-author">[${poem.dynasty}] ${poem.author}</div>

      <div class="poem-lines">
        ${poem.lines.map((line, i) => {
          if (poemMode === 'fill' && i === fillIdx) {
            return `<div class="poem-line"><span class="blank-chip" id="fill-slot">＿＿＿＿＿＿</span></div>`;
          }
          const masked = poemMaskedSet.has(i);
          return `<div class="poem-line ${masked ? 'masked' : ''}" data-line-idx="${i}">${escapeHtml(line)}</div>`;
        }).join('')}
      </div>

      ${poemMode === 'recite' ? `
        <div class="q-actions" style="justify-content:center;margin-top:20px;">
          <button class="btn btn-primary" id="pm-speak">🔊 逐句朗读</button>
          <button class="btn btn-soft" id="pm-mask-all">${poemMaskedSet.size === poem.lines.length ? '全部显示' : '全部遮住背诵'}</button>
        </div>
        <div class="poem-notes">${escapeHtml(poem.notes).replace(/\n/g, '<br/>')}</div>
      ` : fillQuizHtml}
    </div>
  `;

  document.getElementById('poem-back').onclick = () => {
    cleanup();
    activePoemId = null;
    renderPoemsList(container);
  };
  document.getElementById('pm-recite').onclick = () => {
    cleanup();
    poemMode = 'recite';
    renderPoemDetail(container);
  };
  document.getElementById('pm-fill').onclick = () => {
    cleanup();
    poemMode = 'fill';
    renderPoemDetail(container);
  };
  document.getElementById('pm-master').onclick = () => {
    const isNow = togglePoemMastered(poem.id);
    syncChrome();
    showToast(isNow ? '🎉 打卡成功！获得 +5⭐' : '已取消背会标记');
    renderPoemDetail(container);
  };

  if (poemMode === 'recite') {
    container.querySelectorAll('[data-line-idx]').forEach((el) => {
      el.onclick = () => {
        const i = Number(el.dataset.lineIdx);
        if (poemMaskedSet.has(i)) poemMaskedSet.delete(i);
        else poemMaskedSet.add(i);
        el.classList.toggle('masked', poemMaskedSet.has(i));
      };
    });
    document.getElementById('pm-mask-all').onclick = () => {
      if (poemMaskedSet.size === poem.lines.length) poemMaskedSet.clear();
      else poem.lines.forEach((_, i) => poemMaskedSet.add(i));
      renderPoemDetail(container);
    };
    document.getElementById('pm-speak').onclick = () => {
      if (!isSpeechSupported()) {
        showToast('当前浏览器不支持语音朗读');
        return;
      }
      const lineEls = container.querySelectorAll('[data-line-idx]');
      const seq = [`${poem.title}，${poem.dynasty}，${poem.author}`, ...poem.lines];
      stopSpeechSeq = speakSequence(seq, {
        rate: getState().settings.speechRate,
        gapMs: 500,
        onLine: (idx) => {
          lineEls.forEach((el, j) => el.classList.toggle('speaking', j === idx - 1));
        }
      });
    };
  } else {
    container.querySelectorAll('[data-fill-opt]').forEach((btn) => {
      btn.onclick = () => {
        const chosen = fillOpts[Number(btn.dataset.fillOpt)];
        const ok = chosen === fillCorrectLine;
        const slot = document.getElementById('fill-slot');
        if (slot) slot.textContent = fillCorrectLine;
        container.querySelectorAll('[data-fill-opt]').forEach((b) => {
          b.disabled = true;
          const v = fillOpts[Number(b.dataset.fillOpt)];
          if (v === fillCorrectLine) b.classList.add('correct');
          else if (b === btn && !ok) b.classList.add('wrong');
        });
        recordAttempt({
          subject: 'chinese',
          topicId: 'cn-poem-fill',
          topicName: `古诗默写 · 《${poem.title}》`,
          prompt: `《${poem.title}》（${poem.author}）默写填空：${poem.lines.map((l, i) => i === fillIdx ? '＿＿＿＿' : l).join(' ')}`,
          answer: fillCorrectLine,
          userAnswer: chosen,
          explanation: poem.notes,
          isCorrect: ok
        });
        syncChrome();
        document.getElementById('poem-fill-feedback').innerHTML = `
          <div class="feedback-box ${ok ? 'ok' : 'err'}" style="margin-top:14px;">
            <h4>${ok ? '✅ 默写正确！+2⭐' : `❌ 正确诗句是：${escapeHtml(fillCorrectLine)}`}</h4>
            <div style="margin-top:8px;">
              <button class="btn btn-primary btn-sm" id="pm-fill-again">再抽一句测测</button>
            </div>
          </div>
        `;
        document.getElementById('pm-fill-again').onclick = () => renderPoemDetail(container);
      };
    });
  }
}

function initDictQueue() {
  const pool = VOCABULARY.filter((w) => cnSem === 'all' || w.semester === cnSem);
  dictQueue = [...pool].sort(() => Math.random() - 0.5).slice(0, 12);
  dictIdx = 0;
  dictRevealed = false;
  dictShowHint = false;
}

function renderDictation(container) {
  if (!dictQueue.length) initDictQueue();
  const item = dictQueue[dictIdx];
  const chars = [...item.word];

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:14px;">
      <div class="seg-tabs">
        <button class="seg-btn ${cnSem === '5a' ? 'active' : ''}" data-dsem="5a">五上易错词</button>
        <button class="seg-btn ${cnSem === '5b' ? 'active' : ''}" data-dsem="5b">五下易错词</button>
        <button class="seg-btn ${cnSem === 'all' ? 'active' : ''}" data-dsem="all">全部词库</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button class="btn btn-soft btn-sm" id="d-mode-toggle">${dictHidePinyin ? '👁️ 显示拼音（看拼音模式）' : '🎧 隐藏拼音（纯听写模式）'}</button>
        <button class="btn btn-soft btn-sm" id="d-shuffle">🔀 换一组</button>
      </div>
    </div>

    <div class="card" style="max-width:780px;margin:0 auto;">
      <div class="q-meta">
        <span class="unit-tag cn">${item.semester === '5a' ? '五上' : '五下'} · ${item.unit}</span>
        <span style="font-size:13.5px;color:var(--text-muted);font-weight:600;">第 ${dictIdx + 1} / ${dictQueue.length} 词</span>
      </div>

      ${dictHidePinyin && !dictRevealed
        ? `<div class="pinyin-big" style="color:var(--text-muted);font-size:22px;">🎧 点击下方“朗读两遍”，在田字格写出词语</div>`
        : `<div class="pinyin-big">${escapeHtml(item.pinyin)}</div>`
      }

      ${dictRevealed ? `<div class="word-reveal">${escapeHtml(item.word)}</div>` : ''}

      <div class="q-actions" style="justify-content:center;margin-top:8px;">
        <button class="btn btn-primary btn-sm" id="d-speak">🔊 朗读两遍</button>
        <button class="btn btn-soft btn-sm" id="d-hint">💡 易错提示</button>
        <button class="btn btn-soft btn-sm" id="d-clear">🧹 清空田字格</button>
      </div>

      ${dictShowHint || dictRevealed ? `<div class="word-hint">📝 ${escapeHtml(item.hint)}</div>` : ''}

      <div class="tianzige-row" style="grid-template-columns:repeat(${Math.min(4, chars.length)}, minmax(60px, 140px));justify-content:center;">
        ${chars.map((ch, i) => `
          <div class="tianzige-box">
            ${dictRevealed ? `<div class="ghost-char">${escapeHtml(ch)}</div>` : ''}
            <canvas data-tz="${i}"></canvas>
          </div>
        `).join('')}
      </div>

      <div class="q-actions" style="justify-content:center;">
        ${!dictRevealed ? `
          <button class="btn btn-math btn-lg" id="d-reveal">核对答案</button>
        ` : `
          <button class="btn btn-danger-soft btn-lg" id="d-wrong">✗ 写错了（记入错题本）</button>
          <button class="btn btn-primary btn-lg" id="d-right">✓ 写对了（+2⭐）</button>
        `}
      </div>
    </div>
  `;

  // Attach 田字格 canvases
  activeCanvases = [];
  container.querySelectorAll('[data-tz]').forEach((cv) => {
    activeCanvases.push(attachDrawingCanvas(cv, { color: '#1F2933', lineWidth: 5 }));
  });

  container.querySelectorAll('[data-dsem]').forEach((b) => {
    b.onclick = () => {
      cnSem = b.dataset.dsem;
      initDictQueue();
      renderDictation(container);
    };
  });
  document.getElementById('d-mode-toggle').onclick = () => {
    dictHidePinyin = !dictHidePinyin;
    renderDictation(container);
  };
  document.getElementById('d-shuffle').onclick = () => {
    initDictQueue();
    renderDictation(container);
    showToast('已随机抽取一组 12 个易错词');
  };
  document.getElementById('d-speak').onclick = () => {
    const rate = getState().settings.speechRate;
    stopSpeechSeq = speakSequence([item.word, item.word], { rate: Math.max(0.65, rate - 0.1), gapMs: 1100 });
  };
  document.getElementById('d-hint').onclick = () => {
    dictShowHint = !dictShowHint;
    renderDictation(container);
  };
  document.getElementById('d-clear').onclick = () => activeCanvases.forEach((c) => c.clear());

  const revBtn = document.getElementById('d-reveal');
  if (revBtn) {
    revBtn.onclick = () => {
      dictRevealed = true;
      renderDictation(container);
    };
  }
  const rightBtn = document.getElementById('d-right');
  const wrongBtn = document.getElementById('d-wrong');
  const nextWord = (ok) => {
    recordAttempt({
      subject: 'chinese',
      topicId: 'cn-dictation',
      topicName: '语文 · 听写与看拼音写词',
      prompt: `看拼音/听写词语：${item.pinyin}`,
      answer: item.word,
      userAnswer: ok ? item.word : '（手写有误）',
      explanation: item.hint,
      isCorrect: ok
    });
    syncChrome();
    dictIdx = (dictIdx + 1) % dictQueue.length;
    dictRevealed = false;
    dictShowHint = false;
    if (dictIdx === 0) showToast('🎉 本组 12 词完成！已重新循环');
    renderDictation(container);
  };
  if (rightBtn) rightBtn.onclick = () => nextWord(true);
  if (wrongBtn) wrongBtn.onclick = () => nextWord(false);
}

function renderCnQuizHub(container) {
  container.innerHTML = `
    <div class="topic-grid">
      <button class="topic-card cn" id="cnq-5a">
        <div class="topic-card-top"><span class="unit-tag cn">五上期末重点</span></div>
        <h3>五年级上册语文综合闯关</h3>
        <p>说明方法、多音字（冠/间）、古诗理解、动静结合、病句修改、文学常识。</p>
        <div class="topic-meta"><span>精选 10 题</span><strong style="color:var(--cn)">开始 →</strong></div>
      </button>
      <button class="topic-card cn" id="cnq-5b">
        <div class="topic-card-top"><span class="unit-tag cn">五下预习衔接</span></div>
        <h3>五年级下册语文综合闯关</h3>
        <p>四大名著衔接、边塞诗情感、以动衬静手法、高频易错字辨析。</p>
        <div class="topic-meta"><span>精选 5 题</span><strong style="color:var(--cn)">开始 →</strong></div>
      </button>
      <button class="topic-card cn" id="cnq-all">
        <div class="topic-card-top"><span class="unit-tag amber">全年级综合</span></div>
        <h3>上下册混合大挑战</h3>
        <p>随机混合五上与五下全部考点，检验语文基本功。</p>
        <div class="topic-meta"><span>10 题随机</span><strong style="color:var(--cn)">开始 →</strong></div>
      </button>
    </div>
  `;
  document.getElementById('cnq-5a').onclick = () => startCnQuiz('5a');
  document.getElementById('cnq-5b').onclick = () => startCnQuiz('5b');
  document.getElementById('cnq-all').onclick = () => startCnQuiz('all');
}

function renderReadingAndWriting(container) {
  const rd = READING_PASSAGES[activeReadingIdx];
  container.innerHTML = `
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
      ${READING_PASSAGES.map((p, i) => `
        <button class="btn ${i === activeReadingIdx ? 'btn-primary' : 'btn-soft'} btn-sm" data-rd="${i}">
          📄 ${p.title}
        </button>
      `).join('')}
    </div>

    <div class="split-workspace">
      <div class="reading-box">
        <span class="unit-tag cn" style="margin-bottom:8px;display:inline-block;">${rd.tag}</span>
        <h3>${rd.title}</h3>
        ${rd.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      </div>

      <div style="display:flex;flex-direction:column;gap:14px;">
        <div class="card">
          <h3 style="margin:0 0 12px;">📝 阅读理解精练</h3>
          ${rd.questions.map((item, i) => `
            <div style="padding:12px 0;border-bottom:${i < rd.questions.length - 1 ? '1px solid var(--border)' : 'none'};">
              <div style="font-weight:700;margin-bottom:8px;">${i + 1}. ${escapeHtml(item.q)}</div>
              ${item.type === 'choice' ? `
                <div class="options-grid col1" style="gap:8px;margin-top:8px;">
                  ${item.options.map((opt, j) => `
                    <button class="opt-btn cn" style="min-height:44px;font-size:14.5px;" data-rdq="${i}" data-rdo="${j}">
                      <span class="opt-key">${'ABCD'[j]}</span><span>${escapeHtml(opt)}</span>
                    </button>
                  `).join('')}
                </div>
                <div id="rd-fb-${i}"></div>
              ` : `
                <textarea class="answer-text-input" rows="2" placeholder="先口头组织或输入你的思路，再点“看得分点”核对…" style="font-size:14.5px;min-height:66px;"></textarea>
                <div style="margin-top:8px;">
                  <button class="btn btn-soft btn-sm" data-rd-rubric="${i}">👀 查看答题模板与得分点</button>
                </div>
                <div id="rd-rubric-${i}" class="feedback-box hint hidden">${escapeHtml(item.rubric)}</div>
              `}
            </div>
          `).join('')}
        </div>

        <div class="card">
          <h3 style="margin:0 0 10px;">✨ 五年级作文升格 6 步自查表</h3>
          <p style="margin:0 0 12px;font-size:13.5px;color:var(--text-muted);">写完作文交给家长或老师前，自己对照勾选一遍：</p>
          ${WRITING_CHECKLIST.map((c) => `
            <label class="checklist-item">
              <input type="checkbox" data-wchk="${c.id}" ${writingChecks.has(c.id) ? 'checked' : ''}/>
              <div>
                <strong>${c.title}</strong>
                <div style="font-size:13px;color:var(--text-muted);">${c.desc}</div>
              </div>
            </label>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-rd]').forEach((b) => {
    b.onclick = () => {
      activeReadingIdx = Number(b.dataset.rd);
      renderReadingAndWriting(container);
    };
  });
  container.querySelectorAll('[data-rd-rubric]').forEach((b) => {
    b.onclick = () => {
      document.getElementById(`rd-rubric-${b.dataset.rdRubric}`).classList.toggle('hidden');
    };
  });
  container.querySelectorAll('[data-rdq]').forEach((b) => {
    b.onclick = () => {
      const qi = Number(b.dataset.rdq);
      const oi = Number(b.dataset.rdo);
      const item = rd.questions[qi];
      const chosen = item.options[oi];
      const ok = chosen === item.answer;
      container.querySelectorAll(`[data-rdq="${qi}"]`).forEach((btn) => {
        btn.disabled = true;
        const v = item.options[Number(btn.dataset.rdo)];
        if (v === item.answer) btn.classList.add('correct');
        else if (btn === b && !ok) btn.classList.add('wrong');
      });
      document.getElementById(`rd-fb-${qi}`).innerHTML = `
        <div class="feedback-box ${ok ? 'ok' : 'err'}" style="margin-top:8px;padding:10px 14px;font-size:13.5px;">
          ${ok ? '✅ 答对了！' : `正确答案：${escapeHtml(item.answer)}。`}${escapeHtml(item.explanation || '')}
        </div>
      `;
    };
  });
  container.querySelectorAll('[data-wchk]').forEach((el) => {
    el.onchange = () => {
      if (el.checked) writingChecks.add(el.dataset.wchk);
      else writingChecks.delete(el.dataset.wchk);
      if (writingChecks.size === WRITING_CHECKLIST.length) {
        showToast('🌟 6 步全部达标，这篇作文很棒！');
      }
    };
  });
}

// ==================== MISTAKE NOTEBOOK ====================
function renderMistakes() {
  const all = getState().mistakes;
  const list = all.filter((m) => mistakeFilter === 'all' || m.subject === mistakeFilter);

  mainEl.innerHTML = `
    <div class="page-header">
      <div>
        <h1>📌 自动错题本</h1>
        <p>做错的数学计算、应用题、古诗默写、字词听写会自动汇集在这里</p>
      </div>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
        <div class="seg-tabs">
          <button class="seg-btn ${mistakeFilter === 'all' ? 'active' : ''}" data-mf="all">全部 (${all.length})</button>
          <button class="seg-btn ${mistakeFilter === 'math' ? 'active' : ''}" data-mf="math">数学 (${all.filter((m) => m.subject === 'math').length})</button>
          <button class="seg-btn ${mistakeFilter === 'chinese' ? 'active' : ''}" data-mf="chinese">语文 (${all.filter((m) => m.subject === 'chinese').length})</button>
        </div>
        ${list.length ? `<button class="btn btn-soft btn-sm" id="mk-print">🖨️ 打印错题</button>` : ''}
      </div>
    </div>

    ${list.length === 0 ? `
      <div class="card empty-state">
        <div class="big">🎉</div>
        <h3>这里暂时没有错题！</h3>
        <p>去刷一组数学或语文，遇到做错的题目会自动收进来方便考前复习。</p>
      </div>
    ` : list.map((m) => `
      <div class="mistake-item">
        <div class="mistake-top">
          <span class="unit-tag ${m.subject === 'math' ? '' : 'cn'}">${escapeHtml(m.topicName)}</span>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-primary btn-sm" data-mk-done="${m.id}">✓ 已掌握（+1⭐）</button>
          </div>
        </div>
        <div class="mistake-q">${escapeHtml(m.prompt)}</div>
        <div class="mistake-detail">
          <div>当时作答：<strong style="color:var(--danger)">${escapeHtml(m.userAnswer || '未填')}</strong> ｜ 正确答案：<strong style="color:var(--ok)">${escapeHtml(m.answer)}</strong></div>
          ${m.explanation ? `<div style="margin-top:6px;">解析：${escapeHtml(m.explanation)}</div>` : ''}
        </div>
      </div>
    `).join('')}
  `;

  mainEl.querySelectorAll('[data-mf]').forEach((b) => {
    b.onclick = () => {
      mistakeFilter = b.dataset.mf;
      renderMistakes();
    };
  });
  mainEl.querySelectorAll('[data-mk-done]').forEach((b) => {
    b.onclick = () => {
      removeMistake(b.dataset.mkDone);
      showToast('已从错题本移出，+1⭐！');
      renderMistakes();
      syncChrome();
    };
  });
  const pr = document.getElementById('mk-print');
  if (pr) {
    pr.onclick = () => printMistakesSheet(list);
  }
}

// ==================== PARENT & PRINT ====================
function renderParent() {
  const st = getState();
  mainEl.innerHTML = `
    <div class="page-header">
      <div>
        <h1>⚙️ 家长设置与 A4 打印</h1>
        <p>一键生成可打印练习单（含答案页），或备份孩子的学习记录</p>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px;">
      <h3 style="margin:0 0 12px;">🖨️ 一键生成 A4 打印练习单（含独立答案页）</h3>
      <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-muted);">在 iPad 上可直接通过 AirPrint 隔空打印，或选择“储存到文件”保存为 PDF。</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;">
        <button class="btn btn-math" id="pr-math-5a">打印五上数学期末卷（20 题）</button>
        <button class="btn btn-outline" id="pr-math-5b">打印五下数学预习卷（20 题）</button>
        <button class="btn btn-primary" id="pr-cn-dict">打印五上易错词看拼音写词</button>
        <button class="btn btn-soft" id="pr-mistakes">打印当前错题本（${st.mistakes.length} 题）</button>
      </div>
    </div>

    <div class="card" style="margin-bottom:18px;">
      <h3 style="margin:0 0 6px;">🎛️ 学习偏好</h3>
      <div class="setting-row">
        <div>
          <strong>每日打卡目标</strong>
          <small>首页进度条与鼓励提醒的目标题量</small>
        </div>
        <div class="seg-tabs">
          ${[10, 15, 20, 30].map((n) => `
            <button class="seg-btn ${st.settings.dailyGoal === n ? 'active' : ''}" data-goal="${n}">${n} 题</button>
          `).join('')}
        </div>
      </div>

      <div class="setting-row">
        <div>
          <strong>暖色护眼模式</strong>
          <small>使用更柔和的暖纸底色，长时间看 iPad 更舒适</small>
        </div>
        <button class="btn ${st.settings.eyeCare ? 'btn-primary' : 'btn-soft'} btn-sm" id="set-eyecare">
          ${st.settings.eyeCare ? '已开启' : '未开启'}
        </button>
      </div>

      <div class="setting-row">
        <div>
          <strong>语音朗读语速</strong>
          <small>用于听写报词、古诗朗读与读题</small>
        </div>
        <div class="seg-tabs">
          ${[{ v: 0.7, t: '慢速' }, { v: 0.9, t: '适中' }, { v: 1.05, t: '稍快' }].map((o) => `
            <button class="seg-btn ${Math.abs(st.settings.speechRate - o.v) < 0.05 ? 'active' : ''}" data-rate="${o.v}">${o.t}</button>
          `).join('')}
        </div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 6px;">💾 数据备份与管理</h3>
      <p style="margin:0 0 14px;font-size:13.5px;color:var(--text-muted);">所有学习记录均保存在当前设备的浏览器本地，无需注册账号。</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;">
        <button class="btn btn-outline btn-sm" id="btn-export">导出 JSON 备份</button>
        <label class="btn btn-outline btn-sm" style="cursor:pointer;">
          导入备份
          <input type="file" id="inp-import" accept="application/json" style="display:none;" />
        </label>
        <button class="btn btn-soft btn-sm" id="btn-clear-mistakes">清空错题本</button>
        <button class="btn btn-danger-soft btn-sm" id="btn-reset">重置全部进度</button>
      </div>
    </div>
  `;

  document.getElementById('pr-math-5a').onclick = () => printMathSheet('5a', 20);
  document.getElementById('pr-math-5b').onclick = () => printMathSheet('5b', 20);
  document.getElementById('pr-cn-dict').onclick = () => printDictSheet('5a');
  document.getElementById('pr-mistakes').onclick = () => {
    if (!st.mistakes.length) return showToast('错题本是空的哦');
    printMistakesSheet(st.mistakes);
  };

  mainEl.querySelectorAll('[data-goal]').forEach((b) => {
    b.onclick = () => {
      updateSetting('dailyGoal', Number(b.dataset.goal));
      renderParent();
    };
  });
  document.getElementById('set-eyecare').onclick = () => {
    updateSetting('eyeCare', !getState().settings.eyeCare);
    syncChrome();
    renderParent();
  };
  mainEl.querySelectorAll('[data-rate]').forEach((b) => {
    b.onclick = () => {
      updateSetting('speechRate', Number(b.dataset.rate));
      showToast('已更新朗读语速');
      renderParent();
    };
  });

  document.getElementById('btn-export').onclick = () => {
    const blob = new Blob([exportProgressJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `五年级伴学备份_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast('已导出备份文件');
  };
  document.getElementById('inp-import').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importProgressJSON(String(reader.result));
        syncChrome();
        showToast('备份已恢复！');
        renderParent();
      } catch {
        showToast('文件格式有误，导入失败');
      }
    };
    reader.readAsText(file);
  };
  document.getElementById('btn-clear-mistakes').onclick = () => {
    if (confirm('确定清空错题本吗？')) {
      clearMistakes();
      syncChrome();
      renderParent();
    }
  };
  document.getElementById('btn-reset').onclick = () => {
    if (confirm('确定要重置全部学习进度、星星和错题吗？')) {
      resetAllProgress();
      syncChrome();
      renderParent();
      showToast('已重置');
    }
  };
}

// ==================== PRINT GENERATORS ====================
function triggerPrint(html) {
  printArea.innerHTML = html;
  setTimeout(() => window.print(), 80);
}

function printMathSheet(sem, count) {
  const qs = generateFinalMix(sem, count);
  const title = sem === '5a' ? '五年级上册数学 · 期末综合练习单（人教版）' : '五年级下册数学 · 预习专项练习单（人教版）';
  triggerPrint(`
    <div class="print-header">
      <h2>${title}</h2>
      <div class="print-meta">班级：＿＿＿＿＿　姓名：＿＿＿＿＿　日期：＿＿＿＿＿　得分：＿＿＿＿</div>
    </div>
    <div class="print-grid">
      ${qs.map((q, i) => `
        <div class="print-q">
          <div><span class="print-q-num">${i + 1}.</span>${escapeHtml(q.prompt).replace(/\n/g, '<br/>')}</div>
          ${q.diagram ? `<div style="margin-top:8px;">${q.diagram}</div>` : ''}
          ${q.options ? `<div style="margin-top:6px;">${q.options.map((o, j) => `${'ABCD'[j]}. ${escapeHtml(o)}`).join('　')}</div>` : '<div style="margin-top:26px;">答：＿＿＿＿＿＿</div>'}
        </div>
      `).join('')}
    </div>
    <div class="print-page-break"></div>
    <div class="print-header"><h2>参考答案 · ${title}</h2></div>
    <div class="print-answers">
      ${qs.map((q, i) => `<div><strong>${i + 1}.</strong> ${escapeHtml(q.answer)}${q.unit ? ' ' + escapeHtml(q.unit) : ''}</div>`).join('')}
    </div>
  `);
}

function printDictSheet(sem) {
  const words = VOCABULARY.filter((w) => w.semester === sem).slice(0, 24);
  triggerPrint(`
    <div class="print-header">
      <h2>统编版五年级上册 · 看拼音写词语专项练习</h2>
      <div class="print-meta">姓名：＿＿＿＿＿　日期：＿＿＿＿＿　得分：＿＿＿＿</div>
    </div>
    <div class="print-grid" style="grid-template-columns:repeat(3,1fr);">
      ${words.map((w, i) => `
        <div class="print-q" style="text-align:center;">
          <div style="font-size:13px;color:#333;margin-bottom:6px;">${i + 1}. ${escapeHtml(w.pinyin)}</div>
          <div style="font-size:20px;letter-spacing:4px;color:#888;">${'□'.repeat([...w.word].length)}</div>
        </div>
      `).join('')}
    </div>
    <div class="print-page-break"></div>
    <div class="print-header"><h2>参考答案（附易错提示）</h2></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;font-size:13px;">
      ${words.map((w, i) => `<div><strong>${i + 1}. ${escapeHtml(w.word)}</strong>（${escapeHtml(w.pinyin)}）— ${escapeHtml(w.hint)}</div>`).join('')}
    </div>
  `);
}

function printMistakesSheet(list) {
  triggerPrint(`
    <div class="print-header">
      <h2>五年级语数 · 错题重做巩固单</h2>
      <div class="print-meta">共 ${list.length} 题　日期：＿＿＿＿＿</div>
    </div>
    <div class="print-grid">
      ${list.map((m, i) => `
        <div class="print-q">
          <div style="font-size:12px;color:#555;margin-bottom:4px;">[${escapeHtml(m.topicName)}]</div>
          <div><span class="print-q-num">${i + 1}.</span>${escapeHtml(m.prompt).replace(/\n/g, '<br/>')}</div>
        </div>
      `).join('')}
    </div>
    <div class="print-page-break"></div>
    <div class="print-header"><h2>错题参考答案与解析</h2></div>
    <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
      ${list.map((m, i) => `<div><strong>${i + 1}. 答案：${escapeHtml(m.answer)}</strong> ｜ ${escapeHtml(m.explanation || '')}</div>`).join('')}
    </div>
  `);
}

// ==================== BOOT ====================
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => navigate(btn.dataset.view));
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

render();
