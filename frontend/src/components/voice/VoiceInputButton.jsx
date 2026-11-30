import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Radio, Loader } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useVoiceStore } from '../../store';

/**
 * VoiceInputButton - Dictation / Speech-to-Text button for input fields & textareas
 */
export default function VoiceInputButton({
  fieldId,
  onTranscript,
  className = '',
  size = 'md',
  title = 'Click to speak',
}) {
  const { i18n } = useTranslation();
  const { isListening, activeFieldId, startListening, stopListening, supported, audioLevel } = useVoiceStore();

  const isThisFieldListening = isListening && activeFieldId === fieldId;

  if (!supported.stt) {
    return (
      <button
        type="button"
        onClick={() => toast.error('Voice dictation requires Google Chrome or Microsoft Edge browser.', { id: 'voice-err' })}
        title="Speech recognition not supported in this browser"
        aria-label="Speech to text input unsupported"
        className={`inline-flex items-center justify-center rounded-full opacity-40 hover:opacity-75 transition-opacity text-gray-400 ${sizeClasses[size] || sizeClasses.md} ${className}`}
      >
        <MicOff size={iconSizes[size] || 16} />
      </button>
    );
  }

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (isThisFieldListening) {
      stopListening();
    } else {
      startListening({
        fieldId,
        lang: i18n.language || 'en',
        onTranscript: (text, isFinal) => {
          if (onTranscript) onTranscript(text, isFinal);
        },
      });
    }
  };

  const sizeClasses = {
    sm: 'w-7 h-7 p-1 text-xs',
    md: 'w-8 h-8 p-1.5 text-sm',
    lg: 'w-10 h-10 p-2 text-base',
  };

  const iconSizes = {
    sm: 14,
    md: 16,
    lg: 20,
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={isThisFieldListening ? 'Listening... click to stop' : title}
      aria-label="Speech to text input"
      className={`relative inline-flex items-center justify-center rounded-full transition-all duration-200 outline-none focus:ring-2 focus:ring-teal-400 ${
        isThisFieldListening
          ? 'bg-rose-500 text-white shadow-lg shadow-rose-300'
          : 'bg-teal-50 text-teal-600 hover:bg-teal-100 hover:text-teal-700 border border-teal-200'
      } ${sizeClasses[size] || sizeClasses.md} ${className}`}
    >
      {/* Animated pulse wave ring when listening */}
      {isThisFieldListening && (
        <>
          <motion.span
            animate={{ scale: [1, 1.8, 1], opacity: [0.6, 0, 0.6] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-rose-400 -z-10"
          />
          <motion.span
            animate={{ scale: [1, 2.3, 1], opacity: [0.4, 0, 0.4] }}
            transition={{ duration: 1.5, delay: 0.3, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-rose-300 -z-10"
          />
        </>
      )}

      {isThisFieldListening ? (
        <motion.div
          animate={{ scale: [1, 1.15, 1] }}
          transition={{ duration: 0.8, repeat: Infinity }}
        >
          <Radio size={iconSizes[size] || 16} className="text-white animate-pulse" />
        </motion.div>
      ) : (
        <Mic size={iconSizes[size] || 16} />
      )}
    </button>
  );
}
