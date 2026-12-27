import React, { useState, useRef } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';
import { uploadVoiceNote } from '../services/api';
import { AudioPlayer } from './AudioPlayer';
import { Spinner } from './LoadingIndicator';

interface AudioRecorderProps {
  issueId?: string;
  onUploadComplete: (url: string) => void;
  existingAudioUrl?: string | null;
  onRemoveAudio: () => void;
}

export const AudioRecorder: React.FC<AudioRecorderProps> = ({
  issueId,
  onUploadComplete,
  existingAudioUrl,
  onRemoveAudio,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(existingAudioUrl || null);
  const [recorderError, setRecorderError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationRef = useRef<number | null>(null);

  const drawWaveform = () => {
    if (!canvasRef.current || !analyserRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const analyser = analyserRef.current;
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw);

      analyser.getByteFrequencyData(dataArray);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = 3;
      const gap = 2;
      const numBars = Math.floor(canvas.width / (barWidth + gap));
      const step = Math.max(1, Math.floor(bufferLength / numBars));

      let x = 0;

      for (let i = 0; i < numBars; i++) {
        let sum = 0;
        for (let j = 0; j < step; j++) {
          const index = Math.min(i * step + j, bufferLength - 1);
          sum += dataArray[index];
        }
        const average = sum / step;
        const v = average / 255.0;
        const barHeight = Math.max(2, Math.pow(v, 1.2) * canvas.height * 0.9);
        const y = (canvas.height - barHeight) / 2;

        ctx.fillStyle = '#be123c';

        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();

        x += barWidth + gap;
      }
    };

    draw();
  };

  const startRecording = async () => {
    setRecorderError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setRecorderError('Audio recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setIsUploading(true);
        try {
          const url = await uploadVoiceNote(audioBlob, issueId);
          setAudioUrl(url);
          onUploadComplete(url);
        } catch (error) {
          console.error('Failed to upload audio:', error);
          setRecorderError('Failed to upload voice note. Please try again.');
        } finally {
          setIsUploading(false);
        }

        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);

      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioContext = new AudioContextClass();
      audioContextRef.current = audioContext;

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      setTimeout(drawWaveform, 50);
    } catch (error) {
      console.error('Error accessing microphone:', error);
      setRecorderError('Microphone access was blocked. Allow microphone permission in your browser to record.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);

      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(console.error);
      }
    }
  };

  const removeAudio = () => {
    setAudioUrl(null);
    setRecorderError(null);
    onRemoveAudio();
  };

  if (audioUrl) {
    return (
      <div className="flex items-center gap-2.5 w-full">
        <AudioPlayer src={audioUrl} />
        <button
          type="button"
          onClick={removeAudio}
          aria-label="Remove voice note"
          className="flex items-center justify-center w-9 h-9 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/70 transition-colors shrink-0"
          title="Remove voice note"
        >
          <Trash2 size={16} />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 flex-wrap">
        {isRecording ? (
          <button
            type="button"
            onClick={stopRecording}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 hover:bg-rose-100 dark:hover:bg-rose-950/60 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Square size={13} className="fill-current" />
            <span>Stop Recording</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={startRecording}
            disabled={isUploading}
            className="inline-flex items-center gap-2 px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {isUploading ? <Spinner size="xs" /> : <Mic size={14} />}
            <span>{isUploading ? 'Uploading voice note...' : 'Record Voice Note'}</span>
          </button>
        )}

        {isRecording && (
          <div className="flex flex-1 items-center gap-3 px-3 py-1.5 bg-slate-50 dark:bg-[#0B1120] rounded-lg border border-slate-200 dark:border-slate-800 min-w-[180px]">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 shrink-0">
              <span className="w-2 h-2 bg-rose-600 dark:bg-rose-400 rounded-full" />
              <span>Recording</span>
            </div>
            <canvas ref={canvasRef} width="200" height="24" className="w-full max-w-[200px] h-6" />
          </div>
        )}
      </div>

      {recorderError && (
        <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-medium">
          {recorderError}
        </p>
      )}
    </div>
  );
};
