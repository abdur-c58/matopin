"use client";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { toneOf } from "@/lib/cards";
import { type DictSummary, hasHanChars, MAX_SEGMENT_TEXT, spacedPinyin } from "@/lib/dictionary";
import { isAbort, segmentText } from "@/lib/dictionary-client";

/** A run of characters that is one dictionary word (or one character the dictionary doesn't know, or punctuation). */
type Group = { start: number; end: number; text: string; entries: DictSummary[] };

const CLOSE_MS = 140;
const GAP = 8;
const EDGE = 8;
const WIDTH = 288;

/** Splits `chars` into groups by the dictionary's word split. Characters past what one split covers stay on their own. */
function groupsOf(chars: string[], segments: { text: string; entries: DictSummary[] }[]): Group[] {
  const out: Group[] = [];
  let i = 0;
  for (const s of segments) {
    const n = [...s.text].length;
    if (!n) continue;
    out.push({ start: i, end: i + n, text: chars.slice(i, i + n).join(""), entries: s.entries });
    i += n;
  }
  for (; i < chars.length; i++) out.push({ start: i, end: i + 1, text: chars[i], entries: [] });
  return out;
}

function Syllables({ numeric }: { numeric: string }) {
  return spacedPinyin(numeric).split(" ").map((s, i) => (
    <span key={i} style={{ color: `var(--color-tone-${toneOf(s)})` }}>{s}{" "}</span>
  ));
}

function Card({ group }: { group: Group }) {
  const shown = group.entries.slice(0, 3);
  return (
    <>
      <p className="font-hanzi text-xl leading-tight">{group.text}</p>
      {shown.length ? (
        <ul className="mt-1.5 space-y-1.5">
          {shown.map((e) => (
            <li key={e.id} className="text-sm leading-snug">
              <span className="font-medium"><Syllables numeric={e.pinyinNumeric} /></span>
              <span className="text-muted">{e.definitions.slice(0, 3).join("; ")}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-muted">Not in the dictionary.</p>
      )}
      {shown.length > 0 && (
        <Link href={`/dictionary?q=${encodeURIComponent(group.text)}&id=${shown[0].id}`} className="mt-2 inline-block text-xs font-medium text-volt-ink hover:underline">
          Open in dictionary
        </Link>
      )}
    </>
  );
}

/**
 * Mandarin text whose characters group into dictionary words. Pointing at a word (or tapping it on a touch screen)
 * highlights the whole word and shows its pinyin and meaning in a small pop-up. The line is split the first time it's
 * pointed at, so cards that are never hovered cost nothing.
 */
export function WordHover({ chars, render, className = "" }: { chars: string[]; render: (index: number) => ReactNode; className?: string }) {
  const text = chars.join("");
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [active, setActive] = useState<{ index: number; rect: DOMRect; touch: boolean } | null>(null);
  const pending = useRef<{ char: number; el: HTMLElement } | null>(null);
  const loading = useRef<AbortController | null>(null);
  const closing = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const popup = useRef<HTMLDivElement>(null);

  // A different line starts over.
  const [seen, setSeen] = useState(text);
  if (seen !== text) { setSeen(text); setGroups(null); setActive(null); }
  useEffect(() => () => {
    loading.current?.abort();
    loading.current = null;
    pending.current = null;
    clearTimeout(closing.current);
  }, [text]);

  const load = useCallback(() => {
    if (groups || loading.current || !hasHanChars(text)) return;
    const ctrl = new AbortController();
    loading.current = ctrl;
    segmentText([...text].slice(0, MAX_SEGMENT_TEXT).join(""), ctrl.signal).then(
      (segments) => {
        const next = groupsOf(chars, segments);
        setGroups(next);
        // Already pointing at a character while the split loaded: open its word now.
        const p = pending.current;
        if (p) {
          const index = next.findIndex((g) => p.char >= g.start && p.char < g.end);
          if (index >= 0 && hasHanChars(next[index].text)) setActive({ index, rect: p.el.getBoundingClientRect(), touch: false });
        }
      },
      (e: unknown) => { if (!isAbort(e)) loading.current = null; },
    );
  }, [groups, text, chars]);

  const open = (index: number, el: HTMLElement, touch: boolean) => {
    clearTimeout(closing.current);
    setActive({ index, rect: el.getBoundingClientRect(), touch });
  };
  const closeSoon = () => {
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setActive(null), CLOSE_MS);
  };

  // A tap anywhere else, scrolling or resizing closes it.
  useEffect(() => {
    if (!active) return;
    const close = () => setActive(null);
    const outside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popup.current?.contains(t) || (t instanceof Element && t.closest("[data-word-group]"))) return;
      close();
    };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      document.removeEventListener("pointerdown", outside);
    };
  }, [active]);

  const list = groups ?? chars.map((ch, i) => ({ start: i, end: i + 1, text: ch, entries: [] as DictSummary[] }));
  const shown = active && groups ? groups[active.index] : null;

  let style: React.CSSProperties | undefined;
  if (shown && active) {
    const width = Math.min(WIDTH, window.innerWidth - EDGE * 2);
    const left = Math.min(Math.max(active.rect.left + active.rect.width / 2 - width / 2, EDGE), window.innerWidth - width - EDGE);
    const below = active.rect.top < 160;
    style = below
      ? { left, width, top: active.rect.bottom + GAP }
      : { left, width, bottom: window.innerHeight - active.rect.top + GAP };
  }

  return (
    <span className={className} onPointerEnter={load}>
      {list.map((g, gi) => {
        const word = groups !== null && hasHanChars(g.text);
        const on = shown !== null && active?.index === gi;
        return (
          <span
            key={`${g.start}-${g.end}`}
            data-word-group={word ? "" : undefined}
            className={`inline-flex items-end rounded-md transition-colors duration-100 ${on ? "bg-volt-500/20" : ""}`}
            onPointerEnter={(e) => {
              if (e.pointerType === "touch") return;
              if (word) open(gi, e.currentTarget, false);
              else if (!groups) pending.current = { char: g.start, el: e.currentTarget };
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "touch") return;
              if (pending.current?.char === g.start) pending.current = null;
              closeSoon();
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== "touch") return;
              load();
              if (!word) return;
              if (on) setActive(null);
              else open(gi, e.currentTarget, true);
            }}
          >
            {Array.from({ length: g.end - g.start }, (_, k) => render(g.start + k))}
          </span>
        );
      })}
      {shown && style && createPortal(
        <div
          ref={popup}
          role="tooltip"
          className="popup fixed z-[70] p-3 text-left animate-pop"
          style={style}
          onPointerEnter={() => clearTimeout(closing.current)}
          onPointerLeave={(e) => { if (e.pointerType !== "touch") closeSoon(); }}
        >
          <Card group={shown} />
        </div>,
        document.body,
      )}
    </span>
  );
}
