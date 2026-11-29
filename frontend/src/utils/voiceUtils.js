/**
 * voiceUtils.js - Speech-to-Text (STT) and Text-to-Speech (TTS) utilities
 * for e-Praja Citizen Grievance Portal.
 * 
 * Features:
 * - Multi-language speech recognition (Web Speech API)
 * - Multi-language speech synthesis with voice selection & mobile sentence chunking
 * - Web Audio API synthesized audio beeps for mic activation/deactivation feedback
 * - Voice command parsing with multilingual intents
 */

// Mapping i18n language codes to BCP-47 speech recognition/synthesis tags
export const LANGUAGE_SPEECH_MAP = {
  en: 'en-US',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-PT',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  ar: 'ar-SA',
  th: 'th-TH',
  id: 'id-ID',
  vi: 'vi-VN',
  fil: 'fil-PH',
  nl: 'nl-NL',
  pl: 'pl-PL',
  sv: 'sv-SE',
  tr: 'tr-TR',
  uk: 'uk-UA',
  el: 'el-GR',
  cs: 'cs-CZ',
  he: 'he-IL',
};

export const getSpeechLanguage = (lang = 'en') => {
  return LANGUAGE_SPEECH_MAP[lang] || 'en-US';
};

// Check browser support
export const isSpeechRecognitionSupported = () => {
  return typeof window !== 'undefined' && 
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
};

// Explicit microphone permission requester to guide users and trigger prompt
export const requestMicrophonePermission = async () => {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { granted: true };
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // Stop tracks immediately after permission check so audio stream isn't held open
    stream.getTracks().forEach(track => track.stop());
    return { granted: true };
  } catch (err) {
    console.warn('[VoiceSTT] Microphone permission denied or unavailable:', err);
    return { granted: false, error: err.name || 'PermissionDenied' };
  }
};

export const isSpeechSynthesisSupported = () => {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
};

// ── Web Audio Beeps for Audio Feedback ─────────────────────────────────────────
let audioCtx = null;
const getAudioContext = () => {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
};

export const playAudioChime = (type = 'start') => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === 'start') {
      // Pleasant rising chime (start listening)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.12); // G5
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === 'stop') {
      // Gentle lowering tone (stop listening)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now); // E5
      osc.frequency.exponentialRampToValueAtTime(440, now + 0.12); // A4
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'success') {
      // Two-note success chord
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.1); // A5
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.3);
    }
  } catch {
    // Ignore audio autoplay restrictions
  }
};

// ── Text-to-Speech (TTS) Engine ───────────────────────────────────────────────
let currentUtterance = null;

export const stopSpeaking = () => {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
    currentUtterance = null;
  } catch (e) {
    console.warn('[VoiceTTS] Error cancelling speech:', e);
  }
};

export const speakText = (text, options = {}) => {
  if (!isSpeechSynthesisSupported() || !text) return Promise.resolve(false);

  const {
    lang = 'en',
    rate = 1.0,
    pitch = 1.0,
    volume = 1.0,
    onStart,
    onEnd,
    onError,
  } = options;

  stopSpeaking();

  return new Promise((resolve) => {
    try {
      // Strip markdown symbols and clean up text for natural reading
      const cleanText = String(text)
        .replace(/[*_#`~[\]]/g, '')
        .replace(/https?:\/\/\S+/g, 'link')
        .replace(/\n+/g, '. ')
        .trim();

      if (!cleanText) {
        resolve(false);
        return;
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      const bcp47 = getSpeechLanguage(lang);
      utterance.lang = bcp47;
      utterance.rate = Math.max(0.7, Math.min(1.5, rate));
      utterance.pitch = Math.max(0.8, Math.min(1.3, pitch));
      utterance.volume = Math.max(0.1, Math.min(1.0, volume));

      // Attempt to find a matching voice
      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        const primaryCode = bcp47.split('-')[0].toLowerCase();
        const matchedVoice = voices.find(v => 
          v.lang.toLowerCase() === bcp47.toLowerCase() ||
          v.lang.toLowerCase().startsWith(primaryCode)
        );
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }
      }

      utterance.onstart = () => {
        if (onStart) onStart();
      };

      utterance.onend = () => {
        currentUtterance = null;
        if (onEnd) onEnd();
        resolve(true);
      };

      utterance.onerror = (err) => {
        currentUtterance = null;
        if (onError) onError(err);
        resolve(false);
      };

      currentUtterance = utterance;
      window.speechSynthesis.speak(utterance);
    } catch (err) {
      console.warn('[VoiceTTS] Speech failed:', err);
      resolve(false);
    }
  });
};

// ── Speech Recognition (STT) Factory ──────────────────────────────────────────
export const createSpeechRecognition = ({
  lang = 'en',
  continuous = false,
  interimResults = true,
  onResult,
  onError,
  onStart,
  onEnd,
}) => {
  if (!isSpeechRecognitionSupported()) return null;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = new SpeechRecognition();

  recognition.lang = getSpeechLanguage(lang);
  recognition.continuous = continuous;
  recognition.interimResults = interimResults;
  recognition.maxAlternatives = 1;

  let hasEnded = false;
  let hasReceivedResult = false;
  let fallbackAttempted = false;

  recognition.onstart = () => {
    hasEnded = false;
    hasReceivedResult = false;
    playAudioChime('start');
    if (onStart) onStart();
  };

  recognition.onresult = (event) => {
    hasReceivedResult = true;
    let finalTranscript = '';
    let interimTranscript = '';

    for (let i = event.resultIndex; i < event.results.length; ++i) {
      const part = event.results[i][0].transcript;
      if (event.results[i].isFinal) {
        finalTranscript += part;
      } else {
        interimTranscript += part;
      }
    }

    if (onResult) {
      onResult({
        final: finalTranscript.trim(),
        interim: interimTranscript.trim(),
        rawEvent: event,
      });
    }
  };

  recognition.onerror = (event) => {
    const errType = event.error;
    console.warn('[VoiceSTT] SpeechRecognition error:', errType, event);
    
    // If the browser failed due to regional locale network lookup (common in Chromium on localhost),
    // immediately try falling back to en-US or standard locale
    if (errType === 'network' && !fallbackAttempted && recognition.lang !== 'en-US') {
      fallbackAttempted = true;
      try {
        recognition.lang = 'en-US';
        recognition.start();
        return;
      } catch (retryErr) {
        console.warn('[VoiceSTT] Fallback retry failed:', retryErr);
      }
    }

    playAudioChime('stop');
    if (onError) onError(event);
  };

  recognition.onend = () => {
    if (!hasEnded) {
      hasEnded = true;
      playAudioChime('stop');
      if (onEnd) onEnd({ hasReceivedResult });
    }
  };

  return recognition;
};

// ── Multilingual Voice Intent Parser ─────────────────────────────────────────
/**
 * Detects citizen intent from natural speech commands in English, Hindi, and regional keywords
 */
export const parseVoiceCommand = (transcript = '') => {
  const text = transcript.toLowerCase().trim();
  if (!text) return null;

  // 1. Complaint Filing
  if (
    text.includes('complaint') || 
    text.includes('report') || 
    text.includes('post') || 
    text.includes('शिकायत') || 
    text.includes('समस्या') ||
    text.includes('புகார்') ||
    text.includes('ఫిర్యాదు') ||
    text.includes('file')
  ) {
    return { type: 'NAVIGATE', screen: 'complaintForm', message: 'Opening complaint form...' };
  }

  // 2. Track My Complaints
  if (
    text.includes('my complaint') || 
    text.includes('status') || 
    text.includes('track') || 
    text.includes('मेरी शिकायत') || 
    text.includes('स्थिति') ||
    text.includes('history')
  ) {
    return { type: 'NAVIGATE', screen: 'complaints', message: 'Opening your complaints list...' };
  }

  // 3. Rate Public Service
  if (
    text.includes('rate') || 
    text.includes('rating') || 
    text.includes('feedback') || 
    text.includes('रेटिंग') || 
    text.includes('समीक्षा') ||
    text.includes('toilet') ||
    text.includes('bus')
  ) {
    return { type: 'NAVIGATE', screen: 'rateService', message: 'Opening public service rating...' };
  }

  // 4. Community Hub
  if (
    text.includes('community') || 
    text.includes('feed') || 
    text.includes('upvote') || 
    text.includes('समुदाय') ||
    text.includes('चर्चा')
  ) {
    return { type: 'NAVIGATE', screen: 'community', message: 'Opening community hub...' };
  }

  // 5. Civic Quiz
  if (
    text.includes('quiz') || 
    text.includes('earn xp') || 
    text.includes('points') || 
    text.includes('प्रश्नोत्तरी') ||
    text.includes('सवाल')
  ) {
    return { type: 'NAVIGATE', screen: 'quiz', message: 'Opening civic quiz...' };
  }

  // 6. Notifications
  if (
    text.includes('notification') || 
    text.includes('alert') || 
    text.includes('सूचना') || 
    text.includes('अलर्ट')
  ) {
    return { type: 'NAVIGATE', screen: 'notifications', message: 'Opening notifications...' };
  }

  // 7. Home
  if (
    text.includes('home') || 
    text.includes('dashboard') || 
    text.includes('मुख्य पृष्ठ') || 
    text.includes('होम')
  ) {
    return { type: 'NAVIGATE', screen: 'home', message: 'Taking you to home screen...' };
  }

  // 8. Emergency / SOS
  if (
    text.includes('emergency') || 
    text.includes('sos') || 
    text.includes('help me') || 
    text.includes('आपातकाल') || 
    text.includes('मदद')
  ) {
    return { type: 'ACTION', action: 'TRIGGER_SOS', message: 'Activating emergency help...' };
  }

  // 9. Read Current Screen Aloud
  if (
    text.includes('read') || 
    text.includes('speak') || 
    text.includes('सुनो') || 
    text.includes('पढ़ो') || 
    text.includes('बोलकर सुनाओ')
  ) {
    return { type: 'ACTION', action: 'READ_SCREEN', message: 'Reading screen content...' };
  }

  // 10. Switch Language
  if (text.includes('hindi') || text.includes('हिंदी')) {
    return { type: 'SET_LANGUAGE', lang: 'hi', message: 'भाषा को हिंदी में बदल रहे हैं...' };
  }
  if (text.includes('english') || text.includes('अंग्रेजी')) {
    return { type: 'SET_LANGUAGE', lang: 'en', message: 'Switching language to English...' };
  }
  if (text.includes('tamil') || text.includes('तमिल')) {
    return { type: 'SET_LANGUAGE', lang: 'ta', message: 'Switching language to Tamil...' };
  }

  return { type: 'UNKNOWN', text };
};
