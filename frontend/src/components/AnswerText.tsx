import { Fragment, ReactNode } from "react";

// A deliberately limited Markdown subset. React escapes every string.
// No HTML parsing, raw markup, images, links, or third-party renderer.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|__[^_\n]+__|\x60[^\x60\n]+\x60)/g).filter(Boolean).map((part, i) => {
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("\x60") && part.endsWith("\x60") && part.length > 2) return <code key={i}>{part.slice(1,-1)}</code>;
    return part;
  });
}

type Block = { kind: "paragraph" | "heading" | "ul" | "ol"; lines: string[]; start?: number };

function blocks(text: string): Block[] {
  const result: Block[] = [];
  for (const raw of text.replace(/\r\n?/g,"\n").split("\n")) {
    const line = raw.trim();
    if (!line) { result.push({kind:"paragraph",lines:[]}); continue; }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const bullet = /^[-*+]\s+(.+)$/.exec(line);
    const numbered = /^(\d{1,6})[.)]\s+(.+)$/.exec(line);
    const kind = heading ? "heading" : bullet ? "ul" : numbered ? "ol" : "paragraph";
    const value = heading?.[1] ?? bullet?.[1] ?? numbered?.[2] ?? line;
    const last = result[result.length-1];
    if (kind !== "heading" && last?.kind === kind && last.lines.length) last.lines.push(value);
    else result.push({kind,lines:[value],...(numbered ? {start:Number(numbered[1])} : {})});
  }
  return result.filter(b=>b.lines.length);
}

export function AnswerText({ text }: { text: string }) {
  return <div className="answer-text">{blocks(text).map((block,i) => {
    if (block.kind === "heading") return <p key={i}><strong>{inline(block.lines[0])}</strong></p>;
    if (block.kind === "ul") return <ul key={i}>{block.lines.map((line,j)=><li key={j}>{inline(line)}</li>)}</ul>;
    if (block.kind === "ol") return <ol key={i} start={block.start}>{block.lines.map((line,j)=><li key={j}>{inline(line)}</li>)}</ol>;
    return <p key={i}>{block.lines.map((line,j)=><Fragment key={j}>{j > 0 && <br />}{inline(line)}</Fragment>)}</p>;
  })}</div>;
}
