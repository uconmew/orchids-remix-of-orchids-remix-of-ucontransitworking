"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";

// ~60 second experience.
// CURVE: flat -> cliff at 25% -> overdrive 100%->150% speed
// SOUND: 1 impact per word (cloned, fully overlapping) + opening cinematic hit.
//        Riser locked to 50s (before JESUS).
// JESUS: starts tiny (scale 0.1), grows slowly over 4s, stands still, fades out
//        with slight scale-up on exit -> WE'VE BEEN WAITING / JUST FOR YOU

const WORD_POOL = [
  "ALONE?", "ASHAMED?", "NUMB?", "HOLLOW?", "TERRIFIED?", "DESPERATE?",
  "EXHAUSTED?", "ANGRY?", "GRIEVING?", "HOPELESS?", "PANICKING?", "RESTLESS?", "DISGUSTED?", "EMBARRASSED?",
  "FORGOTTEN?", "INCARCERATED?", "HOMELESS?", "RELAPSING?", "EVICTED?", "STILL USING?", "JUST OUT?", "COURT DATE?",
  "ON PROBATION?", "UNEMPLOYABLE?", "LOST CUSTODY?", "NOWHERE LEFT?", "BROKEN?", "DAMAGED?", "DISPOSABLE?",
  "INVISIBLE?", "REJECTED?", "WORTHLESS?", "UNLOVABLE?", "UNFIXABLE?", "A BURDEN?", "A MISTAKE?", "TOO FAR?",
  "BEYOND GRACE?", "NOT ENOUGH?", "ADDICTED?", "GUILTY?", "EVERYONE LEFT?", "YOU LEFT?", "BURNED DOWN?",
  "TOO ASHAMED?", "NO ONE LEFT?", "YOUR KIDS?", "YOUR FAMILY?", "NO ONE CALLS?", "3AM.", "THE FLOOR.",
  "AGAIN.", "STILL HERE.", "CAN'T STOP.", "ONE MORE TIME.", "NO PURPOSE?", "SOMEBODY SAW.", "HE WAITED.",
  "STILL YOU.", "NOT DONE.", "YOUR PAST?", "YOUR PURPOSE.",
];

const FINAL_LINE_1 = ["WE'VE", "BEEN", "WAITING"];
const FINAL_LINE_2 = ["JUST", "FOR", "YOU"];

const shuffle = <T,>(arr: T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

const buildWordList = (): string[] => [
  "Welcome.",
  "United Convicts.",
  ...shuffle(WORD_POOL),
  "HELP?",
  "JESUS.",
];

const STEADY_COUNT       = 8;
const START_INTERVAL     = 2200;
const END_INTERVAL       = 50;
const OVERDRIVE_INTERVAL = 33;
const SNAP_LIFETIME      = 50;
const RISER_DURATION     = 50;

const getInterval = (rawP: number): number => {
  if (rawP <= 0) return START_INTERVAL;
  if (rawP < 0.25) {
    const curve = Math.pow(rawP / 0.25, 16);
    return Math.max(END_INTERVAL, Math.round(START_INTERVAL - curve * (START_INTERVAL - END_INTERVAL)));
  }
  const op = (rawP - 0.25) / 0.75;
  return Math.max(OVERDRIVE_INTERVAL, Math.round(END_INTERVAL - op * (END_INTERVAL - OVERDRIVE_INTERVAL)));
};

const OPENING_HIT_URL      = "https://od.lk/d/NzNfMTEyMzg5ODUxXw/cinematic-hit-425569.mp3";
const IMPACT_AUDIO_URL     = "https://od.lk/d/NzNfMTEyMzg5ODUyXw/cinematic-impact-106030.mp3";
const BACKGROUND_MUSIC_URL = "https://od.lk/d/NzNfMTEyMzkwMDUwXw/emotional-cinematic-inspiring-piano-beautiful-ambient-background-music-238377.mp3";

const preloadAudio = (url: string): HTMLAudioElement => {
  const a = new Audio(url);
  a.preload = "auto";
  return a;
};

const playSound = (audio: HTMLAudioElement | null, vol: number) => {
  if (!audio) return;
  const n = audio.cloneNode(true) as HTMLAudioElement;
  n.volume = Math.min(1, Math.max(0, vol));
  n.play().catch(() => {});
};

const createRiser = (ctx: AudioContext, duration: number) => {
  if (!ctx) return;
  const t = ctx.currentTime;

  const sub = ctx.createOscillator(); const subG = ctx.createGain(); const subF = ctx.createBiquadFilter();
  sub.connect(subF); subF.connect(subG); subG.connect(ctx.destination);
  sub.type = "sawtooth";
  sub.frequency.setValueAtTime(20, t); sub.frequency.exponentialRampToValueAtTime(50, t + duration * 0.6); sub.frequency.exponentialRampToValueAtTime(120, t + duration);
  subF.type = "lowpass"; subF.frequency.setValueAtTime(60, t); subF.frequency.exponentialRampToValueAtTime(200, t + duration * 0.6); subF.frequency.exponentialRampToValueAtTime(900, t + duration); subF.Q.value = 10;
  subG.gain.setValueAtTime(0, t); subG.gain.linearRampToValueAtTime(0.2, t + 3); subG.gain.linearRampToValueAtTime(0.5, t + duration * 0.6); subG.gain.linearRampToValueAtTime(0.85, t + duration - 1); subG.gain.linearRampToValueAtTime(0, t + duration);
  sub.start(t); sub.stop(t + duration);

  const mid = ctx.createOscillator(); const midG = ctx.createGain(); const midF = ctx.createBiquadFilter();
  mid.connect(midF); midF.connect(midG); midG.connect(ctx.destination);
  mid.type = "sine";
  mid.frequency.setValueAtTime(80, t); mid.frequency.exponentialRampToValueAtTime(200, t + duration * 0.5); mid.frequency.exponentialRampToValueAtTime(600, t + duration * 0.75); mid.frequency.exponentialRampToValueAtTime(2000, t + duration);
  midF.type = "bandpass"; midF.frequency.setValueAtTime(200, t); midF.frequency.exponentialRampToValueAtTime(2000, t + duration); midF.Q.value = 3;
  midG.gain.setValueAtTime(0, t); midG.gain.linearRampToValueAtTime(0.1, t + 3); midG.gain.linearRampToValueAtTime(0.3, t + duration * 0.6); midG.gain.linearRampToValueAtTime(0.55, t + duration - 1); midG.gain.linearRampToValueAtTime(0, t + duration);
  mid.start(t); mid.stop(t + duration);

  const trem = ctx.createOscillator(); const tremG = ctx.createGain();
  const lfo = ctx.createOscillator(); const lfoG = ctx.createGain();
  lfo.connect(lfoG); lfoG.connect(tremG.gain);
  lfo.type = "sine"; lfo.frequency.setValueAtTime(0.5, t); lfo.frequency.exponentialRampToValueAtTime(3, t + duration * 0.5); lfo.frequency.exponentialRampToValueAtTime(18, t + duration);
  lfoG.gain.setValueAtTime(0.05, t); lfoG.gain.linearRampToValueAtTime(0.2, t + duration * 0.6); lfoG.gain.linearRampToValueAtTime(0.4, t + duration);
  trem.connect(tremG); tremG.connect(ctx.destination);
  trem.type = "sawtooth"; trem.frequency.setValueAtTime(180, t); trem.frequency.exponentialRampToValueAtTime(900, t + duration);
  tremG.gain.setValueAtTime(0, t); tremG.gain.linearRampToValueAtTime(0.06, t + duration * 0.4); tremG.gain.linearRampToValueAtTime(0.3, t + duration - 2); tremG.gain.linearRampToValueAtTime(0, t + duration);
  lfo.start(t); lfo.stop(t + duration); trem.start(t); trem.stop(t + duration);
};

const getScatterPos = (accelP: number, seed: number) => {
  if (accelP <= 0) return { x: 0, y: 0 };
  const radius = Math.min(accelP * 1.3, 1);
  const maxX = radius * 38, maxY = radius * 38;
  const r1 = Math.sin(seed * 127.1) * 0.5 + 0.5;
  const r3 = Math.sin(seed * 74.3 + 1.2) * 0.5 + 0.5;
  const angle = r1 * Math.PI * 2;
  const dist = 0.4 + r3 * 0.6;
  return { x: Math.cos(angle) * maxX * dist, y: Math.sin(angle) * maxY * dist };
};

type VisibleWord = {
  id: number;
  text: string;
  fadeTime: number;
  x: number;
  y: number;
  blur: number;
};

export default function ThoughtScanHero() {
  const [visibleWords, setVisibleWords] = useState<VisibleWord[]>([]);
  const [hasStarted, setHasStarted]     = useState(false);
  const [showFinal, setShowFinal]       = useState(false);

  const audioCtxRef   = useRef<AudioContext | null>(null);
  const startedRef    = useRef(false);
  const openingHitRef = useRef<HTMLAudioElement | null>(null);
  const impactRef     = useRef<HTMLAudioElement | null>(null);
  const bgMusicRef    = useRef<HTMLAudioElement | null>(null);
  const wordIdRef     = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    openingHitRef.current = preloadAudio(OPENING_HIT_URL);
    impactRef.current     = preloadAudio(IMPACT_AUDIO_URL);
    bgMusicRef.current    = preloadAudio(BACKGROUND_MUSIC_URL);
    if (bgMusicRef.current) bgMusicRef.current.loop = true;
    return () => {
      audioCtxRef.current?.close();
      if (bgMusicRef.current) {
        bgMusicRef.current.pause();
        bgMusicRef.current.currentTime = 0;
      }
    };
  }, []);

  const startAnimation = () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setHasStarted(true);

    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("animationStarted"));
    if (audioCtxRef.current?.state === "suspended") audioCtxRef.current.resume();

    if (openingHitRef.current) playSound(openingHitRef.current, 0.8);
    if (audioCtxRef.current)   createRiser(audioCtxRef.current, RISER_DURATION);

    const WORDS = buildWordList();
    const totalWords = WORDS.length;
    let elapsed = 0;

    WORDS.forEach((word, i) => {
      const isSteady = i < STEADY_COUNT;
      const isHelp   = word === "HELP?";
      const isJesus  = word === "JESUS.";

      const rawP = isSteady
        ? 0
        : Math.max(0, (i - STEADY_COUNT) / (totalWords - STEADY_COUNT - 2));

      const currentInterval = isSteady ? START_INTERVAL : getInterval(rawP);
      const fadeTime = isSteady ? 0.8 : Math.max(0, 0.8 - rawP * 3.2);
      const { x, y } = getScatterPos(rawP, i + 1);
      const blur = isSteady || isJesus ? 0 : rawP * 10;
      const impactVol = isJesus ? 0.5 : isSteady ? 0.45 : Math.min(0.9, 0.45 + rawP * 0.45);

      setTimeout(() => {
        // 1 impact per word — cloned so every word fires independently and overlaps freely
        if (impactRef.current) playSound(impactRef.current, impactVol);

        const id = ++wordIdRef.current;
        setVisibleWords(prev => [...prev, {
          id,
          text: word,
          fadeTime: isJesus ? 1.5 : fadeTime,
          x: isHelp || isJesus ? 0 : x,
          y: isHelp || isJesus ? 0 : y,
          blur,
        }]);

        let lifetime = SNAP_LIFETIME;
        if (isSteady) lifetime = Math.round(START_INTERVAL * 0.75);
        if (isHelp)   lifetime = 1200;
        if (isJesus)  lifetime = 8000; // 4s grow + 4s hold, then exit fade

        setTimeout(() => {
          setVisibleWords(prev => prev.filter(w => w.id !== id));
          if (isJesus) {
            setTimeout(() => {
              setShowFinal(true);
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("wordShuffleComplete"));
              }
              if (bgMusicRef.current) {
                bgMusicRef.current.volume = 0.4;
                bgMusicRef.current.play().catch(() => {});
              }
            }, 300);
          }
        }, lifetime);

      }, elapsed);

      elapsed += isHelp ? 2000 : currentInterval;
    });
  };

  return (
    <div className="relative flex items-center justify-center min-h-screen bg-black overflow-hidden">

      {!hasStarted && (
        <Button
          onClick={startAnimation}
          className="z-50 bg-white text-black hover:scale-110 transition-transform w-24 h-24 rounded-full"
        >
          <Play size={40} />
        </Button>
      )}

      <AnimatePresence mode="popLayout">
        {visibleWords.map((word) => {
          const isJesus = word.text === "JESUS.";
          const isHelp  = word.text === "HELP?";
          return (
            <motion.span
              key={word.id}
              style={{
                position: "absolute",
                left: `calc(50% + ${word.x}vw)`,
                top:  `calc(50% + ${word.y}vh)`,
                transform: "translate(-50%, -50%)",
              }}
              // JESUS: fades in from tiny (0.1) growing to full over 4s, then stands still,
              // exits with slight outward scale + opacity fade
              initial={{
                opacity: isJesus ? 0 : 1,
                scale: isJesus ? 0.1 : 1,
                filter: `blur(${word.blur}px)`,
              }}
              animate={{
                opacity: 1,
                scale: 1,
                filter: "blur(0px)",
              }}
              exit={
                isJesus
                  ? { opacity: 0, scale: 1.15, transition: { duration: 2.5, ease: "easeInOut" } }
                  : { opacity: 0, transition: { duration: word.fadeTime } }
              }
              transition={
                isJesus
                  ? { duration: 4, ease: [0.16, 1, 0.3, 1] }
                  : { duration: 0.05 }
              }
              className={`
                text-center font-black tracking-tighter uppercase select-none pointer-events-none
                ${isJesus
                  ? "text-7xl sm:text-9xl text-white drop-shadow-[0_0_60px_rgba(255,255,255,1)] [text-shadow:0_0_40px_rgba(255,255,255,0.9),0_0_100px_rgba(255,255,255,0.6),0_0_160px_rgba(169,47,250,0.4)]"
                  : isHelp
                  ? "text-6xl sm:text-8xl text-red-500 drop-shadow-[0_0_20px_rgba(239,68,68,0.8)]"
                  : word.text.includes("?")
                  ? "text-4xl sm:text-7xl bg-gradient-to-r from-[#A92FFA] to-[#F28C28] bg-clip-text text-transparent"
                  : "text-4xl sm:text-7xl text-gray-300"
                }
              `}
            >
              {word.text}
            </motion.span>
          );
        })}
      </AnimatePresence>

      {/* Final two messages — fade in staggered after JESUS exits */}
      <AnimatePresence>
        {showFinal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 2, ease: "easeIn" }}
            className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10"
          >
            <div className="flex gap-4 flex-wrap justify-center">
              {FINAL_LINE_1.map((word, i) => (
                <motion.span
                  key={word}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 1.5, delay: i * 0.4 }}
                  className="font-black text-5xl sm:text-7xl text-[#A92FFA] drop-shadow-[0_0_40px_rgba(169,47,250,0.8)] uppercase tracking-tight"
                >
                  {word}
                </motion.span>
              ))}
            </div>
            <div className="flex gap-4 flex-wrap justify-center">
              {FINAL_LINE_2.map((word, i) => (
                <motion.span
                  key={word}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 1.5, delay: 1.2 + i * 0.4 }}
                  className="font-black text-5xl sm:text-7xl text-[#F28C28] drop-shadow-[0_0_40px_rgba(242,140,40,0.8)] uppercase tracking-tight"
                >
                  {word}
                </motion.span>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,black_100%)]" />
    </div>
  );
}
