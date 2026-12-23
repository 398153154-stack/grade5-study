let activeUtter = null;

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking() {
  if (!isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {}
  activeUtter = null;
}

function pickZhVoice() {
  if (!isSpeechSupported()) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  return (
    voices.find((v) => v.lang === 'zh-CN' && /Tingting|Mei-Jia|Xiaoxiao|Google/i.test(v.name)) ||
    voices.find((v) => v.lang === 'zh-CN') ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('zh')) ||
    null
  );
}

export function speak(text, { rate = 0.9, onEnd = null } = {}) {
  if (!isSpeechSupported()) {
    if (onEnd) onEnd();
    return false;
  }
  stopSpeaking();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-CN';
  utter.rate = rate;
  const v = pickZhVoice();
  if (v) utter.voice = v;
  utter.onend = () => {
    activeUtter = null;
    if (onEnd) onEnd();
  };
  utter.onerror = () => {
    activeUtter = null;
    if (onEnd) onEnd();
  };
  activeUtter = utter;
  window.speechSynthesis.speak(utter);
  return true;
}

export function speakSequence(lines, { rate = 0.88, gapMs = 450, onLine = null, onDone = null } = {}) {
  if (!isSpeechSupported() || !lines.length) {
    if (onDone) onDone();
    return false;
  }
  stopSpeaking();
  let stopped = false;
  let i = 0;

  const next = () => {
    if (stopped || i >= lines.length) {
      if (onLine) onLine(-1);
      if (onDone) onDone();
      return;
    }
    const idx = i++;
    if (onLine) onLine(idx);
    const utter = new SpeechSynthesisUtterance(lines[idx]);
    utter.lang = 'zh-CN';
    utter.rate = rate;
    const v = pickZhVoice();
    if (v) utter.voice = v;
    utter.onend = () => {
      if (stopped) return;
      setTimeout(next, gapMs);
    };
    utter.onerror = () => {
      if (stopped) return;
      setTimeout(next, gapMs);
    };
    window.speechSynthesis.speak(utter);
  };

  next();
  return () => {
    stopped = true;
    stopSpeaking();
    if (onLine) onLine(-1);
  };
}
