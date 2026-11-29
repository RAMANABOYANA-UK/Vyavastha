import { motion } from 'framer-motion';
import { Volume2, VolumeX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useVoiceStore } from '../../store';

/**
 * VoiceReaderButton - Text-to-Speech button to read content aloud
 */
export default function VoiceReaderButton({
  speakerId,
  text,
  label = 'Read aloud',
  className = '',
  size = 'md',
  variant = 'icon', // 'icon' | 'pill'
}) {
  const { i18n } = useTranslation();
  const { isSpeaking, activeSpeakerId, speak, stopSpeaking, supported } = useVoiceStore();

  const isThisSpeaking = isSpeaking && activeSpeakerId === speakerId;

  if (!supported.tts || !text) {
    return null;
  }

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (isThisSpeaking) {
      stopSpeaking();
    } else {
      const textToRead = Array.isArray(text) ? text.filter(Boolean).join('. ') : String(text);
      speak(textToRead, {
        speakerId,
        lang: i18n.language || 'en',
      });
    }
  };

  const iconSizes = {
    sm: 14,
    md: 16,
    lg: 20,
  };

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isThisSpeaking ? 'Stop speaking' : label}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition-all ${
          isThisSpeaking
            ? 'bg-amber-500 text-white shadow-md shadow-amber-200'
            : 'bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200'
        } ${className}`}
      >
        {isThisSpeaking ? (
          <>
            <VolumeX size={iconSizes[size] || 14} />
            <span>Stop</span>
            {/* Animated sound wave bars */}
            <span className="flex items-center gap-0.5 ml-1">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  animate={{ height: ['4px', '12px', '4px'] }}
                  transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }}
                  className="w-0.5 bg-white rounded-full inline-block"
                />
              ))}
            </span>
          </>
        ) : (
          <>
            <Volume2 size={iconSizes[size] || 14} />
            <span>{label}</span>
          </>
        )}
      </button>
    );
  }

  const sizeClasses = {
    sm: 'w-7 h-7 p-1 text-xs',
    md: 'w-8 h-8 p-1.5 text-sm',
    lg: 'w-10 h-10 p-2 text-base',
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      title={isThisSpeaking ? 'Stop speaking' : label}
      aria-label={isThisSpeaking ? 'Stop speaking' : label}
      className={`relative inline-flex items-center justify-center rounded-full transition-all duration-200 outline-none focus:ring-2 focus:ring-teal-400 ${
        isThisSpeaking
          ? 'bg-amber-500 text-white shadow-md shadow-amber-200'
          : 'bg-gray-100 text-gray-600 hover:bg-teal-50 hover:text-teal-600 border border-gray-200'
      } ${sizeClasses[size] || sizeClasses.md} ${className}`}
    >
      {isThisSpeaking ? (
        <VolumeX size={iconSizes[size] || 16} className="animate-pulse" />
      ) : (
        <Volume2 size={iconSizes[size] || 16} />
      )}
    </button>
  );
}
