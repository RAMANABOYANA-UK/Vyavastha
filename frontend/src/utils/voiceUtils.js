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
  te: 'te-IN',
  hi: 'hi-IN',
  en: 'en-IN',
  ta: 'ta-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
  or: 'or-IN',
  ur: 'ur-IN',
  as: 'as-IN',
};

export const getSpeechLanguage = (lang = 'te') => {
  return LANGUAGE_SPEECH_MAP[lang] || 'te-IN';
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
  // Check permission state first if supported to avoid unnecessarily interrupting audio hardware
  if (navigator.permissions && navigator.permissions.query) {
    try {
      const status = await navigator.permissions.query({ name: 'microphone' });
      if (status.state === 'granted') {
        return { granted: true };
      }
    } catch {}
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

// ── Persistent Speech Recognition (STT) Session ────────────────────────────
export class SpeechRecognitionSession {
  constructor({
    lang = 'en',
    continuous = true,
    interimResults = true,
    onResult,
    onError,
    onStart,
    onEnd,
    onVolume,
  }) {
    this.lang = lang;
    this.continuous = continuous;
    this.interimResults = interimResults;
    this.onResult = onResult;
    this.onError = onError;
    this.onStart = onStart;
    this.onEnd = onEnd;
    this.onVolume = onVolume;

    this.isActive = false;
    this.hasEnded = false;
    this.hasReceivedResult = false;
    this.currentRec = null;
    this.mediaStream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.animFrameId = null;
    this.restartTimeout = null;
    this.fallbackAttempted = false;
  }

  async start() {
    this.isActive = true;
    this.hasEnded = false;
    this.hasReceivedResult = false;

    // 1. Acquire microphone audio stream to keep hardware warm & power VU meter
    await this._startAudioStream();

    // 2. Play start audio chime
    playAudioChime('start');
    if (this.onStart) this.onStart();

    // 3. Initiate speech recognition instance
    this._startRecognition();
  }

  async _startAudioStream() {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.audioCtx = new AudioContext();
        if (this.audioCtx.state === 'suspended') {
          await this.audioCtx.resume().catch(() => {});
        }
        const source = this.audioCtx.createMediaStreamSource(this.mediaStream);
        this.analyser = this.audioCtx.createAnalyser();
        this.analyser.fftSize = 64;
        source.connect(this.analyser);

        const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
        const checkVolume = () => {
          if (!this.isActive || !this.analyser) return;
          this.analyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          // Scale from 0 to 100
          const level = Math.min(100, Math.round((avg / 128) * 100));
          if (this.onVolume) this.onVolume(level);
          this.animFrameId = requestAnimationFrame(checkVolume);
        };
        this.animFrameId = requestAnimationFrame(checkVolume);
      }
    } catch (e) {
      console.warn('[VoiceSTT] Direct audio stream capture skipped:', e);
    }
  }

  _startRecognition() {
    if (!this.isActive) return;
    if (!isSpeechRecognitionSupported()) return;

    try {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const rec = new SpeechRecognition();

      rec.lang = getSpeechLanguage(this.lang);
      rec.continuous = this.continuous;
      rec.interimResults = this.interimResults;
      rec.maxAlternatives = 1;

      rec.onresult = (event) => {
        this.hasReceivedResult = true;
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

        if (this.onResult) {
          this.onResult({
            final: finalTranscript.trim(),
            interim: interimTranscript.trim(),
            rawEvent: event,
          });
        }
      };

      rec.onerror = (event) => {
        const errType = event.error;
        console.warn('[VoiceSTT] Recognition event error:', errType);

        if (errType === 'network' && !this.fallbackAttempted && this.lang !== 'en') {
          this.fallbackAttempted = true;
          this.lang = 'en';
        }

        // Do not immediately terminate on silence or network blip while session is active
        if (this.onError && errType !== 'no-speech') {
          this.onError(event);
        }
      };

      rec.onend = () => {
        this.currentRec = null;
        // As long as the user hasn't clicked stop, keep listening seamlessly!
        if (this.isActive) {
          clearTimeout(this.restartTimeout);
          this.restartTimeout = setTimeout(() => {
            if (this.isActive) {
              this._startRecognition();
            }
          }, 180);
        } else {
          this._teardown();
        }
      };

      this.currentRec = rec;
      rec.start();
    } catch (err) {
      console.warn('[VoiceSTT] Instance start error:', err);
      if (this.isActive) {
        clearTimeout(this.restartTimeout);
        this.restartTimeout = setTimeout(() => {
          if (this.isActive) {
            this._startRecognition();
          }
        }, 400);
      }
    }
  }

  stop() {
    if (!this.isActive && this.hasEnded) return;
    this.isActive = false;
    clearTimeout(this.restartTimeout);

    if (this.currentRec) {
      try {
        this.currentRec.stop();
      } catch {}
      this.currentRec = null;
    }

    this._teardown();
  }

  abort() {
    this.stop();
  }

  _teardown() {
    if (this.hasEnded) return;
    this.hasEnded = true;
    this.isActive = false;

    clearTimeout(this.restartTimeout);

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }

    if (this.mediaStream) {
      try {
        this.mediaStream.getTracks().forEach((track) => track.stop());
      } catch {}
      this.mediaStream = null;
    }

    if (this.audioCtx) {
      try {
        this.audioCtx.close().catch(() => {});
      } catch {}
      this.audioCtx = null;
    }

    if (this.onVolume) this.onVolume(0);

    playAudioChime('stop');
    if (this.onEnd) {
      this.onEnd({ hasReceivedResult: this.hasReceivedResult });
    }
  }
}

export const createSpeechRecognition = (options = {}) => {
  return new SpeechRecognitionSession(options);
};

// ── Multilingual Voice Intent Parser ─────────────────────────────────────────
/**
 * Detects citizen intent from natural speech commands in Telugu, English, Hindi, and regional keywords
 */
export const parseVoiceCommand = (transcript = '') => {
  const text = transcript.toLowerCase().trim();
  if (!text) return null;

  // 1. Complaint Filing
  if (
    text.includes('complaint') || 
    text.includes('report') || 
    text.includes('post') || 
    text.includes('ఫిర్యాదు') || 
    text.includes('సమస్య') ||
    text.includes('అర్జీ') ||
    text.includes('కంప్లైంట్') ||
    text.includes('शिकायत') || 
    text.includes('file')
  ) {
    return { type: 'NAVIGATE', screen: 'complaintForm', message: 'ఫిర్యాదు నమోదు ఫారమ్‌ను తెరుస్తున్నాము... (Opening complaint form...)' };
  }

  // 2. Track My Complaints
  if (
    text.includes('my complaint') || 
    text.includes('status') || 
    text.includes('track') || 
    text.includes('స్థితి') || 
    text.includes('నా ఫిర్యాదు') || 
    text.includes('ట్రాక్') || 
    text.includes('मेरी शिकायत') || 
    text.includes('history')
  ) {
    return { type: 'NAVIGATE', screen: 'complaints', message: 'మీ ఫిర్యాదుల స్థితిని తెరుస్తున్నాము... (Opening complaints list...)' };
  }

  // 3. Rate Public Service
  if (
    text.includes('rate') || 
    text.includes('rating') || 
    text.includes('feedback') || 
    text.includes('రేటింగ్') || 
    text.includes('సేవ రేటింగ్') || 
    text.includes('సమీక్ష') ||
    text.includes('toilet') ||
    text.includes('bus')
  ) {
    return { type: 'NAVIGATE', screen: 'rateService', message: 'పౌర సేవల రేటింగ్ పేజీని తెరుస్తున్నాము... (Opening service rating...)' };
  }

  // 4. Community Hub
  if (
    text.includes('community') || 
    text.includes('feed') || 
    text.includes('upvote') || 
    text.includes('కమ్యూనిటీ') || 
    text.includes('సంఘం') || 
    text.includes('చర్చ') ||
    text.includes('సమూహం') ||
    text.includes('समुदाय')
  ) {
    return { type: 'NAVIGATE', screen: 'community', message: 'కమ్యూనిటీ వేదికను తెరుస్తున్నాము... (Opening community hub...)' };
  }

  // 5. Civic Quiz
  if (
    text.includes('quiz') || 
    text.includes('earn xp') || 
    text.includes('points') || 
    text.includes('క్విజ్') || 
    text.includes('ప్రశ్నోత్తరాలు') ||
    text.includes('పరీక్ష') ||
    text.includes('xp')
  ) {
    return { type: 'NAVIGATE', screen: 'quiz', message: 'పౌర క్విజ్ ప్రారంభిస్తున్నాము... (Opening civic quiz...)' };
  }

  // 6. Notifications
  if (
    text.includes('notification') || 
    text.includes('alert') || 
    text.includes('నోటిఫికేషన్') || 
    text.includes('హెచ్చరికలు') ||
    text.includes('సమాచారం')
  ) {
    return { type: 'NAVIGATE', screen: 'notifications', message: 'నోటిఫికేషన్లను తెరుస్తున్నాము... (Opening notifications...)' };
  }

  // 7. Home
  if (
    text.includes('home') || 
    text.includes('dashboard') || 
    text.includes('హోమ్') || 
    text.includes('ప్రధాన పేజీ') ||
    text.includes('మొదటి పేజీ')
  ) {
    return { type: 'NAVIGATE', screen: 'home', message: 'ప్రధాన పేజీకి తీసుకెళ్తున్నాము... (Taking you to home screen...)' };
  }

  // 8. Emergency / SOS
  if (
    text.includes('emergency') || 
    text.includes('sos') || 
    text.includes('help me') || 
    text.includes('అత్యవసరం') || 
    text.includes('సహాయం') ||
    text.includes('ఆపద') ||
    text.includes('కాపాడండి')
  ) {
    return { type: 'ACTION', action: 'TRIGGER_SOS', message: 'అత్యవసర సహాయాన్ని ప్రారంభిస్తున్నాము! (Activating emergency help...)' };
  }

  // 9. Read Current Screen Aloud
  if (
    text.includes('read') || 
    text.includes('speak') || 
    text.includes('చదువు') || 
    text.includes('వినిపించు') || 
    text.includes('పేజీ చదువు') ||
    text.includes('స్క్రీన్ చదువు')
  ) {
    return { type: 'ACTION', action: 'READ_SCREEN', message: 'పేజీ వివరాలను చదివి వినిపిస్తున్నాము... (Reading screen content...)' };
  }

  // 10. Switch Language (Indian Languages)
  if (text.includes('telugu') || text.includes('తేలుగూ') || text.includes('తెలుగు')) {
    return { type: 'SET_LANGUAGE', lang: 'te', message: 'భాషను తెలుగుగా ఎంపిక చేసాము...' };
  }
  if (text.includes('hindi') || text.includes('హిందీ') || text.includes('हिंदी')) {
    return { type: 'SET_LANGUAGE', lang: 'hi', message: 'Switching language to Hindi (हिंदी)...' };
  }
  if (text.includes('english') || text.includes('ఇంగ్లీష్') || text.includes('अंग्रेजी')) {
    return { type: 'SET_LANGUAGE', lang: 'en', message: 'Switching language to English...' };
  }
  if (text.includes('tamil') || text.includes('తమిళం') || text.includes('தமிழ்')) {
    return { type: 'SET_LANGUAGE', lang: 'ta', message: 'Switching language to Tamil (தமிழ்)...' };
  }
  if (text.includes('kannada') || text.includes('కన్నడ') || text.includes('ಕನ್ನಡ')) {
    return { type: 'SET_LANGUAGE', lang: 'kn', message: 'Switching language to Kannada (ಕನ್ನಡ)...' };
  }
  if (text.includes('malayalam') || text.includes('మలయాళం') || text.includes('മലയാളം')) {
    return { type: 'SET_LANGUAGE', lang: 'ml', message: 'Switching language to Malayalam (മലയാളം)...' };
  }
  if (text.includes('marathi') || text.includes('మరాఠీ') || text.includes('मराठी')) {
    return { type: 'SET_LANGUAGE', lang: 'mr', message: 'Switching language to Marathi (मराठी)...' };
  }
  if (text.includes('bengali') || text.includes('బెంగాలీ') || text.includes('বাংলা')) {
    return { type: 'SET_LANGUAGE', lang: 'bn', message: 'Switching language to Bengali (বাংলা)...' };
  }
  if (text.includes('gujarati') || text.includes('గుజరాతీ') || text.includes('ગુજરાતી')) {
    return { type: 'SET_LANGUAGE', lang: 'gu', message: 'Switching language to Gujarati (ગુજરાતી)...' };
  }
  if (text.includes('punjabi') || text.includes('పంజాబీ') || text.includes('ਪੰਜਾਬੀ')) {
    return { type: 'SET_LANGUAGE', lang: 'pa', message: 'Switching language to Punjabi (ਪੰਜਾਬੀ)...' };
  }
  if (text.includes('odia') || text.includes('ఒరియా') || text.includes('ଓଡ଼ିଆ')) {
    return { type: 'SET_LANGUAGE', lang: 'or', message: 'Switching language to Odia (ଓଡ଼ିଆ)...' };
  }
  if (text.includes('urdu') || text.includes('ఉర్దూ') || text.includes('اردو')) {
    return { type: 'SET_LANGUAGE', lang: 'ur', message: 'Switching language to Urdu (اردو)...' };
  }
  if (text.includes('assamese') || text.includes('అస్సామీ') || text.includes('অসমীয়া')) {
    return { type: 'SET_LANGUAGE', lang: 'as', message: 'Switching language to Assamese (অসমীয়া)...' };
  }

  // 11. Role Selection (Citizen, Official, Admin)
  if (
    text.includes('citizen') || 
    text.includes('పౌరుడు') || 
    text.includes('ప్రజలు') ||
    text.includes('సామాన్య పౌరుడు') ||
    text.includes('నాగరికుడు') ||
    text.includes('नागरिक')
  ) {
    return { type: 'SELECT_ROLE', role: 'citizen', message: 'పౌరుడి పోర్టల్‌ను ఎంపిక చేసాము. (Selected Citizen role)...' };
  }
  if (
    text.includes('official') || 
    text.includes('officer') || 
    text.includes('అధికారి') || 
    text.includes('ప్రభుత్వ అధికారి') ||
    text.includes('ఆఫీసర్') ||
    text.includes('अधिकारी')
  ) {
    return { type: 'SELECT_ROLE', role: 'official', message: 'ప్రభుత్వ అధికార పోర్టల్‌ను ఎంపిక చేసాము. (Selected Official role)...' };
  }
  if (
    text.includes('admin') || 
    text.includes('administrator') || 
    text.includes('నిర్వాహకుడు') ||
    text.includes('అడ్మిన్') ||
    text.includes('व्यवस्थापक')
  ) {
    return { type: 'SELECT_ROLE', role: 'admin', message: 'వ్యవస్థాపక పోర్టల్‌ను ఎంపిక చేసాము. (Selected Administrator role)...' };
  }

  // 12. Category Selection (Garbage, Road, Sewerage, etc.)
  if (
    text.includes('garbage dump') || 
    text.includes('trash') || 
    text.includes('చెత్త') || 
    text.includes('చెత్త కుప్ప') ||
    text.includes('కచరా') ||
    text.includes('డంప్') ||
    text.includes('कचरा') ||
    text.includes('कूड़ा')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'garbage_dump', message: 'చెత్త కుప్ప విభాగాన్ని ఎంపిక చేసాము... (Selected Garbage Dump)...' };
  }
  if (
    text.includes('dirty spot') || 
    text.includes('గలీజు') || 
    text.includes('అపరిశుభ్రం') || 
    text.includes('మురికి ప్రదేశం') ||
    text.includes('మురికి') ||
    text.includes('गंदगी')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'dirty_spot', message: 'అపరిశుభ్ర ప్రాంతాన్ని ఎంపిక చేసాము... (Selected Dirty Spot)...' };
  }
  if (
    text.includes('road') ||
    text.includes('pothole') ||
    text.includes('రోడ్డు') || 
    text.includes('గుంతలు') ||
    text.includes('రహదారి') ||
    text.includes('పాడైన రోడ్డు')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'dirty_spot', message: 'రోడ్డు గుంతల సమస్యను ఎంపిక చేసాము... (Selected Damaged Road)...' };
  }
  if (
    text.includes('sweeping') || 
    text.includes('ఊడ్చడం') || 
    text.includes('చీపురు') || 
    text.includes('దుమ్ము') ||
    text.includes('झाड़ू')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'sweeping_not_done', message: 'ఊడ్చని ప్రాంతాన్ని ఎంపిక చేసాము... (Selected Sweeping Not Done)...' };
  }
  if (
    text.includes('burning') || 
    text.includes('smoke') || 
    text.includes('కాలిన చెత్త') || 
    text.includes('పొగ') ||
    text.includes('మంటలు') ||
    text.includes('जलाना')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'burning_garbage', message: 'చెత్త తగలబెట్టే సమస్యను ఎంపిక చేసాము... (Selected Burning Garbage)...' };
  }
  if (
    text.includes('sewer') || 
    text.includes('drain') || 
    text.includes('డ్రైనేజీ') || 
    text.includes('కాలువ') ||
    text.includes('మురుగునీరు') ||
    text.includes('మురుగు కాలువ') ||
    text.includes('సీవర్') ||
    text.includes('सीवर')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'sewerage_overflow', message: 'మురుగు కాలువ పొంగుతున్న సమస్యను ఎంపిక చేసాము... (Selected Sewerage Overflow)...' };
  }
  if (
    text.includes('stagnant water') || 
    text.includes('water log') || 
    text.includes('నిలిచిన నీరు') || 
    text.includes('నీరు నిల్వ') ||
    text.includes('నీరు') ||
    text.includes('जलभराव')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'stagnant_water', message: 'నిలిచిన నీటి సమస్యను ఎంపిక చేసాము... (Selected Stagnant Water)...' };
  }
  if (
    text.includes('toilet') || 
    text.includes('open defecation') || 
    text.includes('మరుగుదొడ్డి') || 
    text.includes('టాయిలెట్') ||
    text.includes('బహిరంగ మలవిసర్జన') ||
    text.includes('शौचालय')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'open_defecation', message: 'బహిరంగ మలవిసర్జన / టాయిలెట్ సమస్యను ఎంపిక చేసాము... (Selected Toilet issue)...' };
  }
  if (
    text.includes('animal') || 
    text.includes('stray dog') || 
    text.includes('కుక్కలు') || 
    text.includes('వీధి కుక్కలు') ||
    text.includes('జంతువులు') ||
    text.includes('आवारा पशु')
  ) {
    return { type: 'SELECT_CATEGORY', categoryId: 'stray_animals', message: 'వీధి కుక్కల సమస్యను ఎంపిక చేసాము... (Selected Stray Animals)...' };
  }

  // 13. General Option 1/2/3/4 selection (for Quizzes, Prompts, Multiple Choice)
  if (text.includes('option 1') || text.includes('option one') || text.includes('first option') || text.includes('option a')) {
    return { type: 'SELECT_OPTION_INDEX', index: 0, message: 'Selecting Option 1' };
  }
  if (text.includes('option 2') || text.includes('option two') || text.includes('second option') || text.includes('option b')) {
    return { type: 'SELECT_OPTION_INDEX', index: 1, message: 'Selecting Option 2' };
  }
  if (text.includes('option 3') || text.includes('option three') || text.includes('third option') || text.includes('option c')) {
    return { type: 'SELECT_OPTION_INDEX', index: 2, message: 'Selecting Option 3' };
  }
  if (text.includes('option 4') || text.includes('option four') || text.includes('fourth option') || text.includes('option d')) {
    return { type: 'SELECT_OPTION_INDEX', index: 3, message: 'Selecting Option 4' };
  }

  return { type: 'UNKNOWN', text };
};
