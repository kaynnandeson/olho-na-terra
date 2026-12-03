"use client";

import React, { useState } from "react";
import { Mic, MicOff, Sparkles, X } from "lucide-react";

interface VoiceInputButtonProps {
  label?: string;
  samplePhrases: string[];
  onTranscript: (text: string) => void;
  className?: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: {
    0: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionInstanceLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * RF-31 / RNF-13: Entrada por voz com Web Speech API (PT-BR) + fallback interativo simulado
 * para funcionar em qualquer navegador/dispositivo de teste offline.
 */
export function VoiceInputButton({
  label = "Falar",
  samplePhrases,
  onTranscript,
  className = "",
}: VoiceInputButtonProps) {
  const [listening, setListening] = useState(false);
  const [showSimModal, setShowSimModal] = useState(false);
  const [simText, setSimText] = useState(samplePhrases[0] ?? "");

  const handleClick = () => {
    if (typeof window === "undefined") return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstanceLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstanceLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = "pt-BR";
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        setListening(true);
        rec.onresult = (event) => {
          const text = event.results?.[0]?.[0]?.transcript ?? "";
          if (text) onTranscript(text);
          setListening(false);
        };
        rec.onerror = () => {
          setListening(false);
          setShowSimModal(true);
        };
        rec.onend = () => {
          setListening(false);
        };
        rec.start();
        return;
      } catch {
        setListening(false);
      }
    }

    setShowSimModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-base font-semibold transition ${
          listening
            ? "border-emerald-400 bg-emerald-500/20 text-emerald-200 animate-pulse"
            : "ot-btn-secondary"
        } ${className}`}
        title="Entrada por comando de voz (RF-31 / RNF-13)"
      >
        {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        <span>{listening ? "Ouvindo..." : label}</span>
      </button>

      {showSimModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="ot-card w-full max-w-lg rounded-2xl p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mic className="h-5 w-5 text-emerald-400" />
                <h3 className="text-lg font-bold">Ditado por Voz (RF-31 / RNF-13)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSimModal(false)}
                className="ot-btn-secondary flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
                aria-label="Fechar ditado"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="ot-muted mb-3 text-sm">
              Use um modelo de fala rápida ou digite o comando ditado (fallback offline para dispositivos sem Web Speech API):
            </p>
            <div className="mb-3 flex flex-wrap gap-2">
              {samplePhrases.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => setSimText(phrase)}
                  className="ot-btn-secondary inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3 py-2 text-left text-sm"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>{phrase}</span>
                </button>
              ))}
            </div>
            <textarea
              value={simText}
              onChange={(e) => setSimText(e.target.value)}
              rows={3}
              className="ot-input mb-4 w-full rounded-xl p-3 text-base"
              placeholder="Ex.: 22 mm no Piquete 1..."
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowSimModal(false)}
                className="ot-btn-secondary min-h-[48px] rounded-xl px-4 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (simText.trim()) {
                    onTranscript(simText.trim());
                  }
                  setShowSimModal(false);
                }}
                className="ot-btn-primary min-h-[48px] rounded-xl px-5 font-semibold"
              >
                Aplicar Ditado
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
