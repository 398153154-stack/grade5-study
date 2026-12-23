const STORAGE_KEY = 'grade5_ipad_tutor_v1';

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultState() {
  return {
    stars: 0,
    streak: 0,
    lastActiveDate: null,
    dailyLog: {}, // { 'YYYY-MM-DD': { done: 0, correct: 0 } }
    topicStats: {}, // { topicId: { done: 0, correct: 0 } }
    masteredPoems: [], // [poemId]
    mistakes: [], // [{ id, subject, topicId, topicName, prompt, answer, userAnswer, explanation, ts }]
    settings: {
      dailyGoal: 15,
      eyeCare: false,
      speechRate: 0.9,
      defaultSemester: '5a'
    }
  };
}

let state = loadState();

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      settings: { ...defaultState().settings, ...(parsed.settings || {}) }
    };
  } catch {
    return defaultState();
  }
}

export function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('localStorage save failed', e);
  }
}

export function getState() {
  return state;
}

export function getTodayStats() {
  const key = todayStr();
  return state.dailyLog[key] || { done: 0, correct: 0 };
}

export function getTotalStats() {
  let done = 0;
  let correct = 0;
  for (const k of Object.keys(state.dailyLog)) {
    done += state.dailyLog[k].done || 0;
    correct += state.dailyLog[k].correct || 0;
  }
  return { done, correct, acc: done ? Math.round((correct / done) * 100) : 0 };
}

function touchStreak(todayKey) {
  if (state.lastActiveDate === todayKey) return;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  if (state.lastActiveDate === yKey) {
    state.streak = (state.streak || 0) + 1;
  } else {
    state.streak = 1;
  }
  state.lastActiveDate = todayKey;
}

export function recordAttempt({ subject, topicId, topicName, prompt, answer, userAnswer, explanation, isCorrect, addToMistakes = true }) {
  const key = todayStr();
  if (!state.dailyLog[key]) state.dailyLog[key] = { done: 0, correct: 0 };
  state.dailyLog[key].done += 1;
  if (isCorrect) {
    state.dailyLog[key].correct += 1;
    state.stars += 2;
  }
  touchStreak(key);

  if (!state.topicStats[topicId]) state.topicStats[topicId] = { done: 0, correct: 0 };
  state.topicStats[topicId].done += 1;
  if (isCorrect) state.topicStats[topicId].correct += 1;

  if (!isCorrect && addToMistakes) {
    const exists = state.mistakes.find((m) => m.prompt === prompt && m.topicId === topicId);
    if (!exists) {
      state.mistakes.unshift({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        subject,
        topicId,
        topicName,
        prompt,
        answer: String(answer),
        userAnswer: String(userAnswer ?? ''),
        explanation: explanation || '',
        ts: Date.now()
      });
      if (state.mistakes.length > 200) state.mistakes.length = 200;
    }
  }
  saveState();
}

export function removeMistake(id) {
  state.mistakes = state.mistakes.filter((m) => m.id !== id);
  state.stars += 1;
  saveState();
}

export function clearMistakes() {
  state.mistakes = [];
  saveState();
}

export function togglePoemMastered(poemId) {
  const idx = state.masteredPoems.indexOf(poemId);
  if (idx >= 0) {
    state.masteredPoems.splice(idx, 1);
  } else {
    state.masteredPoems.push(poemId);
    state.stars += 5;
  }
  saveState();
  return state.masteredPoems.includes(poemId);
}

export function updateSetting(key, val) {
  state.settings[key] = val;
  saveState();
}

export function exportProgressJSON() {
  return JSON.stringify(state, null, 2);
}

export function importProgressJSON(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  state = {
    ...defaultState(),
    ...parsed,
    settings: { ...defaultState().settings, ...(parsed.settings || {}) }
  };
  saveState();
  return state;
}

export function resetAllProgress() {
  state = defaultState();
  saveState();
}
