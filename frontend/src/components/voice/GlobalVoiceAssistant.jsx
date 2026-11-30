import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, MicOff, Volume2, VolumeX, Sparkles, X, Radio, 
  HelpCircle, ChevronRight, Navigation, AlertTriangle, Languages
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useUIStore, useVoiceStore, useAuthStore } from '../../store';
import { parseVoiceCommand, playAudioChime } from '../../utils/voiceUtils';

export default function GlobalVoiceAssistant({ onTriggerSOS }) {
  const { t, i18n } = useTranslation();
  const { currentScreen, setScreen } = useUIStore();
  const { 
    isListening, 
    isSpeaking, 
    activeFieldId,
    transcript, 
    interimTranscript, 
    startListening, 
    stopListening, 
    speak, 
    stopSpeaking,
    isAssistantOpen,
    setAssistantOpen,
    supported,
    audioLevel
  } = useVoiceStore();

  const [assistantMessage, setAssistantMessage] = useState('');
  const [feedbackState, setFeedbackState] = useState('idle'); // 'idle' | 'listening' | 'processing' | 'answering'
  const isAssistantListening = isListening && activeFieldId === 'assistant';

  // Screen summaries for the "Read Screen" feature
  const getScreenSummary = (screen) => {
    switch (screen) {
      case 'home':
        return 'Welcome to e-Praja Citizen Grievance Portal. Here you can file complaints, track your reports, rate public services, and participate in community discussions.';
      case 'complaintForm':
        return 'You are on the Complaint Registration page. You can upload photo evidence, let our AI verify the problem, and provide issue details.';
      case 'complaints':
        return 'This is your complaints tracking page. You can review your filed complaints, view assigned departments, and track resolution timelines.';
      case 'rateService':
        return 'You are on the Public Service Rating page. Rate civic amenities like public toilets, bus stops, parks, and waste collection in your area.';
      case 'community':
        return 'Welcome to Community Hub. Citizens collaborate, discuss local neighborhood issues, and upvote high-priority grievances.';
      case 'quiz':
        return 'Welcome to the Civic Quiz. Test your knowledge about civic rights, government services, and earn experience points.';
      case 'notifications':
        return 'Here are your recent updates, department action reports, and complaint status changes.';
      default:
        return 'You are using e-Praja, your AI-powered civic governance assistant.';
    }
  };

  // Open modal and immediately start listening
  const handleOpenAssistant = () => {
    setAssistantOpen(true);
    setFeedbackState('listening');
    setAssistantMessage('Listening... speak a command like "File a complaint", "Track status", or "Read screen".');

    // Start listening directly on user interaction so microphone permission can prompt
    startAssistantListening();
  };

  const handleCloseAssistant = () => {
    stopListening();
    stopSpeaking();
    setAssistantOpen(false);
    setFeedbackState('idle');
  };

  const startAssistantListening = () => {
    setFeedbackState('listening');
    startListening({
      fieldId: 'assistant',
      lang: i18n.language || 'en',
      onTranscript: (spokenText) => {
        if (spokenText) {
          setAssistantMessage(`Hearing: "${spokenText}"`);
        }
      },
      onFinal: (finalText) => {
        handleProcessCommand(finalText);
      }
    });
  };

  // Execute recognized command
  const handleProcessCommand = (spokenText) => {
    setFeedbackState('processing');
    const intent = parseVoiceCommand(spokenText);

    if (!intent || intent.type === 'UNKNOWN') {
      const fallbackMsg = `I heard: "${spokenText}". Try saying "File a complaint", "Track complaints", "Rate service", or "Read screen".`;
      setAssistantMessage(fallbackMsg);
      setFeedbackState('answering');
      speak(fallbackMsg, { lang: i18n.language || 'en', speakerId: 'assistant' });
      return;
    }

    playAudioChime('success');

    if (intent.type === 'NAVIGATE') {
      setAssistantMessage(intent.message);
      setFeedbackState('answering');
      speak(intent.message, {
        lang: i18n.language || 'en',
        speakerId: 'assistant',
        onEnd: () => {
          setScreen(intent.screen);
          setAssistantOpen(false);
        }
      });
    } else if (intent.type === 'ACTION' && intent.action === 'TRIGGER_SOS') {
      setAssistantMessage('Activating emergency SOS service!');
      speak('Activating emergency SOS service!', {
        lang: i18n.language || 'en',
        speakerId: 'assistant',
        onEnd: () => {
          setAssistantOpen(false);
          if (onTriggerSOS) onTriggerSOS();
        }
      });
    } else if (intent.type === 'ACTION' && intent.action === 'READ_SCREEN') {
      const summary = getScreenSummary(currentScreen);
      setAssistantMessage(summary);
      setFeedbackState('answering');
      speak(summary, {
        lang: i18n.language || 'en',
        speakerId: 'assistant'
      });
    } else if (intent.type === 'SET_LANGUAGE') {
      setAssistantMessage(intent.message);
      setFeedbackState('answering');
      speak(intent.message, {
        lang: intent.lang,
        speakerId: 'assistant',
        onEnd: () => {
          i18n.changeLanguage(intent.lang);
          localStorage.setItem('userLanguage', intent.lang);
          window.dispatchEvent(new CustomEvent('voice-language-selected', { detail: intent.lang }));
          setAssistantOpen(false);
        }
      });
    } else if (intent.type === 'SELECT_ROLE') {
      setAssistantMessage(intent.message);
      setFeedbackState('answering');
      speak(intent.message, {
        lang: i18n.language || 'en',
        speakerId: 'assistant',
        onEnd: () => {
          window.dispatchEvent(new CustomEvent('voice-role-selected', { detail: intent.role }));
          setAssistantOpen(false);
        }
      });
    } else if (intent.type === 'SELECT_CATEGORY') {
      setAssistantMessage(intent.message);
      setFeedbackState('answering');
      speak(intent.message, {
        lang: i18n.language || 'en',
        speakerId: 'assistant',
        onEnd: () => {
          window.dispatchEvent(new CustomEvent('voice-category-selected', { detail: intent.categoryId }));
          setScreen('form');
          setAssistantOpen(false);
        }
      });
    } else if (intent.type === 'SELECT_OPTION_INDEX') {
      setAssistantMessage(intent.message);
      setFeedbackState('answering');
      speak(intent.message, {
        lang: i18n.language || 'en',
        speakerId: 'assistant',
        onEnd: () => {
          window.dispatchEvent(new CustomEvent('voice-option-selected', { detail: intent.index }));
          setAssistantOpen(false);
        }
      });
    }
  };

  const quickCommands = [
    { label: '📝 File Complaint', command: 'File a complaint' },
    { label: '🔍 Track Status', command: 'Track my complaints' },
    { label: '⭐ Rate Service', command: 'Rate a service' },
    { label: '🗑️ Garbage Dump', command: 'Garbage Dump' },
    { label: '🇮🇳 Hindi', command: 'Hindi' },
    { label: '🇺🇸 English', command: 'English' },
    { label: '👤 Citizen', command: 'Citizen' },
    { label: '🏛️ Official', command: 'Official' },
    { label: '1️⃣ Option 1', command: 'Option 1' },
    { label: '🔊 Read Screen', command: 'Read this page' },
    { label: '🚨 Emergency SOS', command: 'Emergency' },
  ];

  return (
    <>
      {/* Floating Voice Assistant Trigger (FAB) */}
      <div className="fixed bottom-20 right-4 z-40">
        <motion.button
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          onClick={handleOpenAssistant}
          aria-label="Open Voice Assistant"
          className="relative flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-teal-600 to-indigo-600 text-white shadow-xl shadow-teal-700/30 border-2 border-white/40 backdrop-blur-md"
        >
          {/* Subtle pulse effect */}
          <span className="absolute -inset-1 rounded-full bg-teal-400 opacity-30 animate-ping -z-10" />

          <Sparkles size={16} className="text-amber-300 animate-spin" style={{ animationDuration: '6s' }} />
          <Mic size={18} />
          <span className="text-xs font-bold tracking-wide">Voice AI</span>
        </motion.button>
      </div>

      {/* Voice Assistant Modal */}
      <AnimatePresence>
        {isAssistantOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-sm rounded-3xl bg-white shadow-2xl overflow-hidden border border-gray-100 flex flex-col"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-teal-600 to-indigo-700 text-white px-5 py-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
                    <Sparkles size={18} className="text-amber-300" />
                  </div>
                  <div>
                    <h2 className="font-bold text-sm tracking-wide">e-Praja Voice Assistant</h2>
                    <p className="text-[11px] text-teal-100">Speak naturally in your language</p>
                  </div>
                </div>

                <button
                  onClick={handleCloseAssistant}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Main Body */}
              <div className="p-6 flex flex-col items-center text-center">
                {/* Visualizer / Microphone Wave */}
                <div className="relative my-4 flex items-center justify-center">
                  {/* Ripples when listening */}
                  {isAssistantListening && (
                    <>
                      <motion.div
                        animate={{ scale: [1, 1.8, 1], opacity: [0.5, 0, 0.5] }}
                        transition={{ duration: 1.6, repeat: Infinity }}
                        className="absolute w-24 h-24 rounded-full bg-teal-400 -z-10"
                      />
                      <motion.div
                        animate={{ scale: [1, 2.4, 1], opacity: [0.3, 0, 0.3] }}
                        transition={{ duration: 1.6, delay: 0.3, repeat: Infinity }}
                        className="absolute w-24 h-24 rounded-full bg-indigo-400 -z-10"
                      />
                    </>
                  )}

                  <button
                    onClick={() => {
                      if (isAssistantListening) stopListening();
                      else startAssistantListening();
                    }}
                    className={`w-20 h-20 rounded-full flex items-center justify-center shadow-xl transition-all ${
                      isAssistantListening
                        ? 'bg-gradient-to-br from-rose-500 to-red-600 text-white shadow-rose-300 scale-105'
                        : isSpeaking
                        ? 'bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-amber-300'
                        : 'bg-gradient-to-br from-teal-500 to-indigo-600 text-white shadow-teal-300 hover:scale-105'
                    }`}
                  >
                    {isAssistantListening ? (
                      <Radio size={36} className="animate-pulse" />
                    ) : isSpeaking ? (
                      <Volume2 size={36} className="animate-bounce" />
                    ) : (
                      <Mic size={36} />
                    )}
                  </button>
                </div>

                {/* State Label & Live Equalizer */}
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-2">
                  {isAssistantListening
                    ? 'Listening... speak now'
                    : isSpeaking
                    ? 'Assistant Speaking...'
                    : 'Tap mic to speak'}
                </p>

                {/* Real-time soundwave VU meter bars */}
                {isAssistantListening && (
                  <div className="flex items-center gap-1 mt-2.5 h-6">
                    {[0.4, 0.8, 1.2, 0.9, 0.5, 0.7, 1.1, 0.6].map((multiplier, idx) => {
                      const barHeight = Math.max(5, Math.min(26, 5 + (audioLevel || 8) * multiplier * 0.28));
                      return (
                        <motion.span
                          key={idx}
                          animate={{ height: `${barHeight}px` }}
                          transition={{ duration: 0.1 }}
                          className="w-1 rounded-full bg-gradient-to-t from-teal-500 to-indigo-600"
                        />
                      );
                    })}
                  </div>
                )}

                {/* Spoken Transcript Preview */}
                {(transcript || interimTranscript) && (
                  <div className="w-full mt-3 p-3 rounded-2xl bg-teal-50/70 border border-teal-100 text-sm text-teal-900 font-medium italic">
                    "{transcript || interimTranscript}"
                  </div>
                )}

                {/* Assistant Spoken / Reply Message */}
                {assistantMessage && (
                  <div className="w-full mt-3 p-3.5 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-700 text-left leading-relaxed">
                    <span className="font-semibold text-teal-700 block mb-1">e-Praja:</span>
                    {assistantMessage}
                  </div>
                )}

                {/* Quick Voice Command Chips */}
                <div className="w-full mt-5 text-left">
                  <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">
                    Quick Commands:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {quickCommands.map((item, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleProcessCommand(item.command)}
                        className="px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 hover:bg-teal-50 hover:text-teal-700 text-gray-700 transition-colors border border-gray-200/80"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="bg-gray-50 px-5 py-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
                <span className="flex items-center gap-1.5">
                  <Languages size={14} className="text-teal-600" />
                  Language: <strong className="text-gray-700 uppercase">{i18n.language || 'EN'}</strong>
                </span>
                {isSpeaking && (
                  <button
                    onClick={stopSpeaking}
                    className="text-amber-600 hover:text-amber-700 font-semibold flex items-center gap-1"
                  >
                    <VolumeX size={14} /> Stop Audio
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
