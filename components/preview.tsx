"use client";
import { AnimatePresence, motion } from "motion/react";
import { LoaderCircle } from "lucide-react";
import { hasKana, LANG_INFO } from "@/lib/lang";
import { CARD_KIND_LABELS, type Card, dialogueTurns, exampleLines, exampleSpoken, hasExample, isConversation, rubyPieces, toneOf, wordSpoken } from "@/lib/cards";
import { useCardLang } from "./lang-context";
import { useAi } from "./profiles";
import { WordHover } from "./word-hover";
import { Button } from "./ui";

/** Tone-coloured pinyin. Kana readings have no tones, so they stay plain. */
export function Pinyin({ text }: { text: string }) {
  if (hasKana(text)) return <span>{text.trim()}</span>;
  return text.trim().split(/\s+/).filter(Boolean).map((s, i) => (
    <span key={i} style={{ color: `var(--color-tone-${toneOf(s)})` }}>{s}</span>
  ));
}

const TONES = [
  { tone: 1, mark: "mā", name: "1st" },
  { tone: 2, mark: "má", name: "2nd" },
  { tone: 3, mark: "mǎ", name: "3rd" },
  { tone: 4, mark: "mà", name: "4th" },
  { tone: 5, mark: "ma", name: "Neutral" },
];

export function ToneLegend({ className = "flex" }: { className?: string }) {
  return (
    <div className={`items-center gap-3 text-xs ${className}`} role="note" aria-label="Tone colours">
      <span className="font-medium text-muted">Tones</span>
      <ul className="grid flex-1 grid-cols-5 gap-1 text-center">
        {TONES.map(({ tone, mark, name }) => (
          <li key={tone} title={`${name} tone`}>
            <span className="block text-sm font-semibold" style={{ color: `var(--color-tone-${tone})` }}>{mark}</span>
            <span className="block text-[11px] text-muted">{name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** `lookup` lets pointing at a Mandarin word show its dictionary meaning; study cards turn it on once the answer shows. */
export function RubyLine({ hanzi, pinyin, large = false, lookup = true }: { hanzi: string; pinyin: string; large?: boolean; lookup?: boolean }) {
  const cardLang = useCardLang();
  const lang = LANG_INFO[cardLang].speech;
  const pySize = large ? "text-sm" : "text-[11px]";
  const length = [...hanzi.trim()].length;
  const ziSize = large ? (length > 8 ? "text-2xl" : length > 3 ? "text-4xl" : "text-6xl") : "text-lg";
  if (!hanzi.trim()) return <span className={large ? "text-3xl font-medium" : "text-base"}><Pinyin text={pinyin} /></span>;
  const pieces = rubyPieces(hanzi, pinyin);
  if (pieces.length === 1 && [...pieces[0].zi].length > 1) {
    return (
      <span data-ruby lang={lang} className="inline-flex flex-col items-center gap-1">
        <span data-reading className={`font-medium leading-tight ${pySize}`}><Pinyin text={pieces[0].py} /></span>
        <span className={`font-hanzi leading-tight ${ziSize}`}>{pieces[0].zi}</span>
      </span>
    );
  }
  const piece = (i: number) => (
    <span key={i} className="inline-flex flex-col items-center px-0.5">
      <span data-reading className={`font-medium leading-tight ${pySize} ${hasKana(pieces[i].py) ? "text-muted" : ""}`} style={pieces[i].py && !hasKana(pieces[i].py) ? { color: `var(--color-tone-${toneOf(pieces[i].py)})` } : undefined}>{pieces[i].py || "\u00a0"}</span>
      <span className={`font-hanzi leading-tight ${ziSize}`}>{pieces[i].zi}</span>
    </span>
  );
  // Mandarin with one piece per character: pointing at a word highlights it and shows its dictionary meaning.
  if (lookup && cardLang === "zh" && pieces.every((p) => [...p.zi].length === 1)) {
    return (
      <span data-ruby lang={lang} className="inline-flex flex-wrap items-end justify-center">
        <WordHover chars={pieces.map((p) => p.zi)} render={piece} className="contents" />
      </span>
    );
  }
  return (
    <span data-ruby lang={lang} className="inline-flex flex-wrap items-end justify-center">
      {pieces.map((_, i) => piece(i))}
    </span>
  );
}

export function ExampleBlock({ card }: { card: Card }) {
  if (!hasExample(card) || (!card.example.trim() && !card.exampleMeaning.trim())) return null;
  const conversation = isConversation(card.example);
  const glosses = dialogueTurns(card.exampleMeaning);
  return (
    <div className="space-y-2 text-sm text-muted">
      {exampleLines(card.example, card.exampleReading).map((line, i) => (
        <p key={i} className="flex items-end justify-center gap-2">
          {conversation && <span className="pb-0.5 text-xs font-medium text-ink">{line.speaker}</span>}
          <RubyLine hanzi={line.hanzi} pinyin={line.pinyin} />
        </p>
      ))}
      <div className="space-y-0.5">
        {glosses.map((gloss, i) => (
          <p key={i}>{isConversation(card.exampleMeaning) && <span className="font-medium text-ink">{gloss.speaker}: </span>}{gloss.text}</p>
        ))}
      </div>
    </div>
  );
}

export type Listening = "word" | "example" | null;

export function Preview({ card, listening, onListen, speed, speeds, onSpeed }: {
  card: Card; listening: Listening; onListen: (part: "word" | "example") => void;
  speed: number; speeds: number[]; onSpeed: (speed: number) => void;
}) {
  const lang = useCardLang();
  const voices = useAi()("voice");
  const hasWord = wordSpoken(card, lang, voices).length > 0;
  const showExample = hasExample(card) && (voices || exampleSpoken(card, lang, false).length > 0);
  const exampleReady = exampleSpoken(card, lang, voices).length > 0;
  const audible = voices || hasWord || exampleReady;
  return (
    <section className="surface p-5" aria-label="Card preview">
      <AnimatePresence mode="wait">
        <motion.div
          key={card.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.14 }}
          className="space-y-4 text-center"
        >
          <div className="grid min-h-28 place-items-center pt-2">
            {card.term || card.reading ? <RubyLine hanzi={card.term} pinyin={card.reading} large /> : <span className="font-hanzi text-6xl text-volt-ink/25">{lang === "ja" ? "語" : "字"}</span>}
          </div>
          <p className="min-h-6 text-base">{card.meaning || <span className="text-muted">Meaning</span>}</p>
          <ExampleBlock card={card} />
        </motion.div>
      </AnimatePresence>
      {audible && <>
      <div className={`mt-5 grid gap-2 ${showExample ? "grid-cols-2" : "grid-cols-1"}`}>
        <Button variant="shard" disabled={!hasWord || Boolean(listening)} onClick={() => onListen("word")}>
          {listening === "word" && <LoaderCircle className="size-4 animate-spin" />}Play {card.kind === "term" ? "word" : CARD_KIND_LABELS[card.kind].toLowerCase()}
        </Button>
        {showExample && (
          <Button variant="shard" disabled={!exampleReady || Boolean(listening)} onClick={() => onListen("example")} title={exampleReady ? undefined : `This card has no ${LANG_INFO[lang].name} example`}>
            {listening === "example" && <LoaderCircle className="size-4 animate-spin" />}Play example
          </Button>
        )}
      </div>
      <div className="mt-3 flex items-center justify-center gap-2">
        <span className="text-xs text-muted">Speed</span>
        <div role="radiogroup" aria-label="Playback speed" className="inline-flex rounded-md border border-line p-0.5">
          {speeds.map((s) => (
            <button
              key={s} type="button" role="radio" aria-checked={speed === s} onClick={() => onSpeed(s)}
              className={`h-7 rounded-sm px-2 text-xs font-medium tabular-nums transition-colors ${speed === s ? "bg-volt-600 text-on-volt hover:bg-volt-hover" : "text-muted hover:bg-volt-50 hover:text-ink"}`}
            >
              {s}×
            </button>
          ))}
        </div>
      </div>
      </>}
    </section>
  );
}
