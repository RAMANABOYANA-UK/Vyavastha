import { create } from 'zustand';
import toast from 'react-hot-toast';
import { 
  speakText, 
  stopSpeaking as stopVoiceSpeaking, 
  createSpeechRecognition,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  requestMicrophonePermission
} from '../utils/voiceUtils';

let activeRecognitionInstance = null;

export const useVoiceStore = create((set, get) => ({
  // State
  isListening: false,
  isSpeaking: false,
  activeFieldId: null,
  activeSpeakerId: null,
  transcript: '',
  interimTranscript: '',
  voiceGuideEnabled: typeof window !== 'undefined' 
    ? localStorage.getItem('epraja_voice_guide') !== 'false' 
    : true,
  speechRate: 1.0,
  isAssistantOpen: false,
  supported: {
    stt: isSpeechRecognitionSupported(),
    tts: isSpeechSynthesisSupported(),
  },

  // Actions
  setAssistantOpen: (open) => set({ isAssistantOpen: open }),

  setVoiceGuide: (enabled) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('epraja_voice_guide', String(enabled));
    }
    set({ voiceGuideEnabled: enabled });
  },

  setSpeechRate: (rate) => set({ speechRate: rate }),

  clearTranscript: () => set({ transcript: '', interimTranscript: '' }),

  // Start speech recognition for a specific field or the global assistant
  startListening: async ({ fieldId = 'global', lang = 'en', onTranscript, onFinal }) => {
    const { isListening, stopListening } = get();
    if (isListening) {
      stopListening();
    }

    if (!isSpeechRecognitionSupported()) {
      toast.error('Voice recognition is not supported in this browser. Please use Chrome or Edge.', { id: 'voice-unsupported' });
      return false;
    }

    // Verify or request microphone permission
    const perm = await requestMicrophonePermission();
    if (!perm.granted) {
      toast.error('Microphone permission was denied. Please allow microphone access in your browser address bar.', { id: 'voice-perm' });
      return false;
    }

    set({ 
      isListening: true, 
      activeFieldId: fieldId, 
      transcript: '', 
      interimTranscript: '' 
    });

    try {
      activeRecognitionInstance = createSpeechRecognition({
        lang,
        continuous: false,
        interimResults: true,
        onStart: () => {
          set({ isListening: true });
        },
        onResult: ({ final, interim }) => {
          if (interim) {
            set({ interimTranscript: interim });
            if (onTranscript) onTranscript(interim, false);
          }
          if (final) {
            set({ transcript: final, interimTranscript: '' });
            if (onTranscript) onTranscript(final, true);
            if (onFinal) onFinal(final);
          }
        },
        onError: (err) => {
          console.warn('[VoiceStore] Recognition error:', err?.error || err);
          if (err?.error === 'not-allowed') {
            toast.error('Microphone access blocked. Click the lock/camera icon in your address bar to allow.', { id: 'mic-blocked' });
          } else if (err?.error === 'no-speech') {
            // No speech detected
          } else if (err?.error === 'network') {
            // Web Speech API uses cloud servers. If cloud recognition is blocked/offline in the browser,
            // provide a helpful hint without breaking UI flow
            toast('Google Speech server unavailable. Using direct audio input.', { icon: '🎙️', id: 'mic-network' });
          }
          set({ isListening: false, activeFieldId: null });
        },
        onEnd: () => {
          set({ isListening: false, activeFieldId: null });
          activeRecognitionInstance = null;
        },
      });

      if (activeRecognitionInstance) {
        activeRecognitionInstance.start();
        return true;
      }
    } catch (err) {
      console.warn('[VoiceStore] Failed to start recognition:', err);
      if (err?.name === 'NotAllowedError') {
        toast.error('Microphone permission blocked. Please allow mic access in your browser settings.');
      } else {
        toast.error('Could not activate microphone. Please try again.');
      }
      set({ isListening: false, activeFieldId: null });
    }

    return false;
  },

  // Stop active speech recognition
  stopListening: () => {
    if (activeRecognitionInstance) {
      try {
        activeRecognitionInstance.stop();
      } catch {}
      activeRecognitionInstance = null;
    }
    set({ isListening: false, activeFieldId: null });
  },

  // Speak text aloud
  speak: async (text, options = {}) => {
    const { speechRate } = get();
    const speakerId = options.speakerId || 'global';

    set({ isSpeaking: true, activeSpeakerId: speakerId });

    const success = await speakText(text, {
      ...options,
      rate: options.rate || speechRate,
      onStart: () => {
        set({ isSpeaking: true, activeSpeakerId: speakerId });
        if (options.onStart) options.onStart();
      },
      onEnd: () => {
        set({ isSpeaking: false, activeSpeakerId: null });
        if (options.onEnd) options.onEnd();
      },
      onError: (e) => {
        set({ isSpeaking: false, activeSpeakerId: null });
        if (options.onError) options.onError(e);
      },
    });

    if (!success) {
      set({ isSpeaking: false, activeSpeakerId: null });
    }

    return success;
  },

  // Stop text-to-speech
  stopSpeaking: () => {
    stopVoiceSpeaking();
    set({ isSpeaking: false, activeSpeakerId: null });
  },
}));
