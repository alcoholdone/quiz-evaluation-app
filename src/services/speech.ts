import { isSeparatorChar } from '@/engine';

export interface SpeechHighlightState {
  phase: 'idle' | 'spelling' | 'word' | 'meaning';
  activeLetterIndex: number | null;
  doneLetterIndices: number[];
}

export const IDLE_SPEECH_STATE: SpeechHighlightState = {
  phase: 'idle',
  activeLetterIndex: null,
  doneLetterIndices: [],
};

let currentSpeechToken: symbol | null = null;
let lastCancelTime = 0;
let activeUtterances: SpeechSynthesisUtterance[] = [];
let speechKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
let speechTimers: ReturnType<typeof setTimeout>[] = [];
let speechInitialized = false;
let activeStateCallback: ((state: SpeechHighlightState) => void) | null = null;

function clearSpeechTimers(): void {
  for (const id of speechTimers) {
    clearTimeout(id);
  }
  speechTimers = [];
}

function scheduleSpeechTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout> {
  const id = setTimeout(() => {
    speechTimers = speechTimers.filter((t) => t !== id);
    fn();
  }, ms);
  speechTimers.push(id);
  return id;
}

function supportsSpeech(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function initSpeechEngine(): void {
  if (speechInitialized || !supportsSpeech()) return;
  speechInitialized = true;

  window.speechSynthesis.getVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => {
    window.speechSynthesis.getVoices();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }
  });

  // Unlock autoplay speech on the very first user gesture (Chrome / iOS Safari).
  let primed = false;
  const primeSpeech = () => {
    if (primed) return;
    primed = true;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
  };
  for (const evt of ['pointerdown', 'touchstart', 'keydown'] as const) {
    window.addEventListener(evt, primeSpeech, { once: true, capture: true });
  }
}

export function startSpeechKeepAlive(): void {
  if (speechKeepAliveTimer || !supportsSpeech()) return;
  speechKeepAliveTimer = setInterval(() => {
    const synth = window.speechSynthesis;
    if (synth.speaking || synth.pending) {
      synth.resume();
    } else if (speechKeepAliveTimer) {
      clearInterval(speechKeepAliveTimer);
      speechKeepAliveTimer = null;
    }
  }, 5000);
}

export function stopAllSpeech(): void {
  currentSpeechToken = null;
  clearSpeechTimers();
  activeUtterances = [];

  if (activeStateCallback) {
    activeStateCallback(IDLE_SPEECH_STATE);
    activeStateCallback = null;
  }

  if (supportsSpeech()) {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      lastCancelTime = Date.now();
    }
  }
}

export function getVoice(langPrefix: string): SpeechSynthesisVoice | null {
  if (!supportsSpeech()) return null;
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((v) => v.lang.startsWith(langPrefix) && v.localService) ??
    voices.find((v) => v.lang.startsWith(langPrefix)) ??
    null
  );
}

export function makeUtterance(
  text: string,
  lang: string,
  rate = 1,
): SpeechSynthesisUtterance | null {
  if (!supportsSpeech()) return null;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const voice = getVoice(lang.slice(0, 2));
  if (voice) u.voice = voice;

  activeUtterances.push(u);
  const cleanup = () => {
    activeUtterances = activeUtterances.filter((item) => item !== u);
  };
  u.addEventListener('end', cleanup);
  u.addEventListener('error', cleanup);
  return u;
}

export function speakEN(text: string, rate = 0.8): SpeechSynthesisUtterance | null {
  if (!supportsSpeech()) return null;
  window.speechSynthesis.resume();
  const u = makeUtterance(text, 'en-US', rate);
  if (!u) return null;
  window.speechSynthesis.speak(u);
  startSpeechKeepAlive();
  return u;
}

const SENTENCE_SPLIT_RE = /(?<=[.!?])\s+|\s+[—/]\s+/;

export function speakSentenceEN(text: string, rate = 0.65): void {
  if (!supportsSpeech()) return;
  const segments = text
    .split(SENTENCE_SPLIT_RE)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (segments.length === 0) return;

  stopAllSpeech();
  if (segments.length === 1) {
    speakEN(segments[0] ?? text, rate);
    return;
  }

  const token = Symbol('sentence');
  currentSpeechToken = token;
  startSpeechKeepAlive();

  const playAt = (index: number) => {
    if (currentSpeechToken !== token) return;
    const segment = segments[index];
    if (!segment) return;

    const u = makeUtterance(segment, 'en-US', rate);
    if (!u) return;

    let advanced = false;
    const next = () => {
      if (advanced || currentSpeechToken !== token) return;
      advanced = true;
      if (index + 1 < segments.length) {
        scheduleSpeechTimer(() => playAt(index + 1), 500);
      } else {
        currentSpeechToken = null;
      }
    };

    u.addEventListener('end', next);
    u.addEventListener('error', next);
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(u);
    scheduleSpeechTimer(next, Math.max(2500, segment.length * 140));
  };

  if (Date.now() - lastCancelTime < 200) {
    scheduleSpeechTimer(() => playAt(0), 80);
  } else {
    playAt(0);
  }
}

export function speakTH(text: string, rate = 1): SpeechSynthesisUtterance | null {
  if (!supportsSpeech()) return null;
  window.speechSynthesis.resume();
  const u = makeUtterance(text, 'th-TH', rate);
  if (!u) return null;
  window.speechSynthesis.speak(u);
  startSpeechKeepAlive();
  return u;
}

export function playFeedbackSounds(utterances: Array<SpeechSynthesisUtterance | null>): void {
  const valid = utterances.filter((u): u is SpeechSynthesisUtterance => u !== null);
  if (valid.length === 0 || !supportsSpeech()) return;

  const doSpeak = () => {
    window.speechSynthesis.resume();
    for (const u of valid) {
      window.speechSynthesis.speak(u);
    }
    startSpeechKeepAlive();
  };

  if (Date.now() - lastCancelTime < 200) {
    scheduleSpeechTimer(doSpeak, 80);
  } else {
    doSpeak();
  }
}

export function testAndResetVoice(): { ok: boolean; message: string } {
  if (!supportsSpeech()) {
    return {
      ok: false,
      message: 'เบราว์เซอร์นี้ไม่รองรับระบบเสียงพูด กรุณาใช้ Chrome หรือ Safari ล่าสุด',
    };
  }

  const synth = window.speechSynthesis;
  stopAllSpeech();
  synth.cancel();
  synth.resume();

  const voices = synth.getVoices();
  if (!voices || voices.length === 0) {
    return {
      ok: false,
      message: 'ยังไม่พบเสียงพูดในเบราว์เซอร์ ลองปิดแล้วเปิดหน้าต่างเบราว์เซอร์ใหม่อีกครั้ง',
    };
  }

  playFeedbackSounds([
    makeUtterance('Hello!', 'en-US', 0.9),
    makeUtterance('ระบบเสียงพร้อมใช้งานแล้วจ้า', 'th-TH', 1),
  ]);

  return {
    ok: true,
    message: `ทดสอบเสียงแล้ว (${voices.length} เสียงพร้อมใช้)`,
  };
}

export interface SpellAndSpeakItem {
  word: string;
  meaning: string;
  type?: 'command';
}

export interface SpellAndSpeakOptions {
  rate?: number;
  onStateChange?: (state: SpeechHighlightState) => void;
}

export function spellAndSpeak(item: SpellAndSpeakItem, options: SpellAndSpeakOptions = {}): void {
  if (!supportsSpeech()) return;

  const rate = options.rate ?? 0.72;
  const onStateChange = options.onStateChange;

  stopAllSpeech();
  const token = Symbol('speech');
  currentSpeechToken = token;
  activeStateCallback = onStateChange ?? null;

  const emit = (next: SpeechHighlightState) => {
    if (currentSpeechToken === token && onStateChange) {
      onStateChange(next);
    }
  };

  const finish = () => {
    if (currentSpeechToken === token) {
      emit(IDLE_SPEECH_STATE);
      currentSpeechToken = null;
      activeStateCallback = null;
    }
  };

  const letterCount = item.word.split('').filter((c) => !isSeparatorChar(c)).length;
  const estimatedMs = Math.round((letterCount * 950 + 2800) / (rate || 0.72));
  const cleanupTimer = scheduleSpeechTimer(finish, estimatedMs);

  const queueAll = () => {
    if (currentSpeechToken !== token) {
      clearTimeout(cleanupTimer);
      return;
    }
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
    startSpeechKeepAlive();

    const doneIndices: number[] = [];

    if (item.type !== 'command') {
      const chars = item.word.split('');
      for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i] ?? '';
        if (isSeparatorChar(ch)) continue;
        const u = makeUtterance(ch.toLowerCase(), 'en-US', Math.max(0.42, rate * 0.62));
        if (!u) continue;
        u.onstart = () => {
          if (currentSpeechToken !== token) {
            window.speechSynthesis.cancel();
            return;
          }
          emit({ phase: 'spelling', activeLetterIndex: i, doneLetterIndices: [...doneIndices] });
        };
        u.onend = () => {
          doneIndices.push(i);
          emit({ phase: 'spelling', activeLetterIndex: null, doneLetterIndices: [...doneIndices] });
        };
        window.speechSynthesis.speak(u);
      }
    }

    const wordU = makeUtterance(item.word, 'en-US', rate);
    if (wordU) {
      wordU.onstart = () => {
        if (currentSpeechToken !== token) {
          window.speechSynthesis.cancel();
          return;
        }
        emit({ phase: 'word', activeLetterIndex: null, doneLetterIndices: [...doneIndices] });
      };
      window.speechSynthesis.speak(wordU);
    }

    const thU = makeUtterance(item.meaning, 'th-TH', 1);
    if (thU) {
      thU.onstart = () => {
        emit({ phase: 'meaning', activeLetterIndex: null, doneLetterIndices: [...doneIndices] });
      };
      thU.onend = () => {
        clearTimeout(cleanupTimer);
        finish();
      };
      window.speechSynthesis.speak(thU);
    }
  };

  if (Date.now() - lastCancelTime < 200) {
    scheduleSpeechTimer(queueAll, 80);
  } else {
    queueAll();
  }
}
