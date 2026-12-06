import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Check, Copy, FileText, List, X } from "lucide-react";
import type { Locale } from "../i18n/translations";

import overviewDoc from "../../docs/01-project-overview.md?raw";
import userGuideDoc from "../../docs/02-user-guide.md?raw";
import techArchDoc from "../../docs/03-tech-architecture.md?raw";
import skillsDoc from "../../docs/04-engineering-skills.md?raw";

export interface ProjectDocEntry {
  readonly id: string;
  readonly index: number;
  readonly filename: string;
  readonly tabLabelEn: string;
  readonly tabLabelVi: string;
  readonly content: string;
}

export const PROJECT_DOCS_CATALOG: readonly ProjectDocEntry[] = [
  {
    id: "overview",
    index: 0,
    filename: "docs/01-project-overview.md",
    tabLabelEn: "01 Overview",
    tabLabelVi: "01 Tổng Quan",
    content: overviewDoc,
  },
  {
    id: "user-guide",
    index: 1,
    filename: "docs/02-user-guide.md",
    tabLabelEn: "02 User Guide",
    tabLabelVi: "02 Hướng Dẫn",
    content: userGuideDoc,
  },
  {
    id: "tech-architecture",
    index: 2,
    filename: "docs/03-tech-architecture.md",
    tabLabelEn: "03 Tech Stack",
    tabLabelVi: "03 Công Nghệ",
    content: techArchDoc,
  },
  {
    id: "engineering-skills",
    index: 3,
    filename: "docs/04-engineering-skills.md",
    tabLabelEn: "04 Skills Matrix",
    tabLabelVi: "04 Kỹ Năng",
    content: skillsDoc,
  },
];

type MarkdownBlock =
  | { readonly type: "heading"; readonly level: 1 | 2 | 3 | 4; readonly text: string; readonly slug: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "blockquote"; readonly lines: readonly string[] }
  | { readonly type: "code"; readonly language: string; readonly code: string }
  | { readonly type: "ul"; readonly items: readonly { readonly text: string; readonly nested: boolean }[] }
  | { readonly type: "ol"; readonly items: readonly string[] }
  | { readonly type: "table"; readonly headers: readonly string[]; readonly rows: readonly (readonly string[])[] }
  | { readonly type: "hr" };

export interface ParsedHeading {
  readonly level: 1 | 2 | 3 | 4;
  readonly text: string;
  readonly slug: string;
}

function slugifyHeading(raw: string, seq: number): string {
  const base = raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `doc-sec-${seq}-${base || "section"}`;
}

function plainHeadingText(raw: string): string {
  return raw.replace(/`([^`]+)`/g, "$1").replace(/\*\*([^*]+)\*\*/g, "$1");
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return false;
  const cells = splitTableRow(trimmed);
  return cells.length >= 2 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function parseMarkdownDocument(rawMarkdown: string): {
  blocks: MarkdownBlock[];
  headings: ParsedHeading[];
} {
  const clean = rawMarkdown.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = clean.split("\n");
  const blocks: MarkdownBlock[] = [];
  const headings: ParsedHeading[] = [];
  let i = 0;
  let headingSeq = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const language = trimmed.slice(3).trim() || "text";
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: "code", language, code: codeLines.join("\n") });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Headings (# .. ####)
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4;
      const text = headingMatch[2].trim();
      headingSeq += 1;
      const slug = slugifyHeading(text, headingSeq);
      blocks.push({ type: "heading", level, text, slug });
      headings.push({ level, text, slug });
      i += 1;
      continue;
    }

    // Pipe table
    if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowLine = lines[i].trim();
        if (!rowLine || !rowLine.includes("|")) break;
        rows.push(splitTableRow(rowLine));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: quoteLines });
      continue;
    }

    // Unordered list (supports 2-space nested items)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: { text: string; nested: boolean }[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const rawItem = lines[i];
        const indent = rawItem.search(/\S/);
        const itemText = rawItem.replace(/^\s*[-*]\s+/, "").trim();
        items.push({ text: itemText, nested: indent >= 2 });
        i += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph (coalesce contiguous plain text lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        curTrim.startsWith("```") ||
        curTrim.startsWith("#") ||
        curTrim.startsWith(">") ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(curTrim) ||
        /^\s*[-*]\s+/.test(cur) ||
        /^\s*\d+\.\s+/.test(cur) ||
        (curTrim.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      paraLines.push(curTrim);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    } else {
      i += 1;
    }
  }

  return { blocks, headings };
}

function isSafeLinkHref(href: string): boolean {
  const lower = href.trim().toLowerCase();
  return (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("./") ||
    lower.startsWith("/")
  );
}

const INLINE_TOKEN_RE = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  let tokenIdx = 0;

  for (const match of text.matchAll(INLINE_TOKEN_RE)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(text.slice(lastIndex, start));
    }
    const token = match[0];
    const key = `${keyPrefix}-t-${tokenIdx++}`;

    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="border border-emerald-500/30 bg-[#04080E] px-1.5 py-0.5 font-mono text-[11px] text-emerald-300"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-bold text-white">
          {renderInlineMarkdown(token.slice(2, -2), key)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={key} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith("[")) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch && isSafeLinkHref(linkMatch[2])) {
        const label = linkMatch[1];
        const href = linkMatch[2].trim();
        const isExternal = href.startsWith("http://") || href.startsWith("https://");
        nodes.push(
          <a
            key={key}
            href={href}
            target={isExternal ? "_blank" : undefined}
            rel={isExternal ? "noopener noreferrer" : undefined}
            className="text-cyan-300 underline decoration-cyan-400/50 underline-offset-2 hover:text-emerald-300"
          >
            {label}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

export interface ProjectDocsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly locale: Locale;
}

export const ProjectDocsDrawer: React.FC<ProjectDocsDrawerProps> = ({
  open,
  onClose,
  locale,
}) => {
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);

  const activeDoc = PROJECT_DOCS_CATALOG[activeTabIndex] ?? PROJECT_DOCS_CATALOG[0];

  const parsed = useMemo(
    () => parseMarkdownDocument(activeDoc.content),
    [activeDoc.content],
  );

  const navHeadings = useMemo(
    () => parsed.headings.filter((h) => h.level === 2 || h.level === 3),
    [parsed.headings],
  );

  // Dispatch tvt:pause-bg-webgl so background WebGL uses 0% GPU while reading
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: open } }),
    );
    return () => {
      window.dispatchEvent(
        new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: false } }),
      );
    };
  }, [open]);

  // Escape key & scroll lock while open
  useEffect(() => {
    if (!open || typeof document === "undefined" || typeof window === "undefined") return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    setCopied(false);
    if (scrollPaneRef.current) {
      scrollPaneRef.current.scrollTop = 0;
    }
  }, [activeTabIndex]);

  const handleCopyMarkdown = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeDoc.content);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      setCopied(false);
    }
  };

  const handleJumpToSection = (slug: string) => {
    const container = scrollPaneRef.current;
    if (!container) return;
    const target = container.querySelector<HTMLElement>(`[data-doc-slug="${slug}"]`);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  if (!open || typeof document === "undefined") {
    return null;
  }

  const isVi = locale === "vi";

  const modalNode = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#03060B]/88 p-2 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-testid="project-docs-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-docs-title"
        className="flex h-[min(90vh,840px)] w-[min(1200px,100%)] flex-col overflow-hidden border border-emerald-400/50 bg-[#070B11] text-[#EDF2F7] shadow-2xl"
      >
        {/* Top Dossier Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-500/25 bg-[#05090F] px-3.5 py-2.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-cyan-400/55 bg-cyan-500/15 text-cyan-200">
              <BookOpen className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <h2
                id="project-docs-title"
                className="truncate text-xs font-extrabold uppercase tracking-wider text-white sm:text-sm"
              >
                {isVi
                  ? "HỒ SƠ KỸ THUẬT // SENTINEL AGENT FIREWALL"
                  : "ENGINEERING DOSSIER // SENTINEL AGENT FIREWALL"}
              </h2>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <FileText className="h-3 w-3" /> {activeDoc.filename}
                </span>
                <span className="hidden text-slate-500 sm:inline">|</span>
                <span className="hidden text-slate-400 sm:inline">
                  {isVi ? "WebGL nền tạm dừng (0% GPU)" : "Background WebGL paused (0% GPU)"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-[10px]">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              className={`inline-flex items-center gap-1 border px-2.5 py-1.5 font-bold studio-transition ${
                copied
                  ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                  : "border-white/15 bg-white/5 text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200"
              }`}
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied
                ? isVi
                  ? "ĐÃ CHÉP MD"
                  : "COPIED MD"
                : isVi
                  ? "SAO CHÉP MD"
                  : "COPY MARKDOWN"}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? "Đóng tài liệu" : "Close documentation"}
              className="inline-flex items-center gap-1 border border-rose-500/45 bg-rose-500/15 px-2.5 py-1.5 font-bold text-rose-200 studio-transition hover:bg-rose-500/25"
            >
              <X className="h-3.5 w-3.5" /> ESC
            </button>
          </div>
        </div>

        {/* 4 Standalone Document Switcher Tabs */}
        <div
          role="tablist"
          aria-label={isVi ? "Danh mục tài liệu dự án" : "Project documentation tabs"}
          className="grid grid-cols-2 gap-1.5 border-b border-white/10 bg-[#060A10] px-3.5 py-2 font-mono sm:grid-cols-4 sm:px-5"
        >
          {PROJECT_DOCS_CATALOG.map((doc) => {
            const isActive = doc.index === activeTabIndex;
            return (
              <button
                key={doc.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`project-docs-tab-${doc.index}`}
                onClick={() => setActiveTabIndex(doc.index)}
                className={`border px-2.5 py-2 text-left text-[11px] font-bold studio-transition ${
                  isActive
                    ? "border-emerald-400 bg-emerald-500/18 text-emerald-200"
                    : "border-white/12 bg-[#0B1018] text-slate-300 hover:border-emerald-400/45 hover:text-white"
                }`}
              >
                <div className="truncate">{isVi ? doc.tabLabelVi : doc.tabLabelEn}</div>
                <div className="mt-0.5 truncate text-[9px] font-normal text-slate-400">
                  {doc.filename.replace("docs/", "")}
                </div>
              </button>
            );
          })}
        </div>

        {/* Mobile / Tablet Quick Section Jump Bar */}
        {navHeadings.length > 0 && (
          <div className="flex items-center gap-2 border-b border-white/10 bg-[#080D14] px-3.5 py-2 font-mono text-[10px] lg:hidden">
            <List className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <select
              aria-label={isVi ? "Chuyển nhanh mục" : "Quick section jump"}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleJumpToSection(e.target.value);
              }}
              className="min-w-0 flex-1 border border-white/15 bg-[#05080D] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="" disabled>
                {isVi ? "Chuyển nhanh tới mục..." : "Jump to section..."}
              </option>
              {navHeadings.map((h) => (
                <option key={h.slug} value={h.slug}>
                  {h.level === 3 ? `  - ${plainHeadingText(h.text)}` : plainHeadingText(h.text)}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Main Split Body: Quick Section Jump Rail + Pure JSX Markdown Reader */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="hidden w-[256px] shrink-0 flex-col border-r border-white/10 bg-[#05080E] lg:flex">
            <div className="flex items-center gap-1.5 border-b border-white/10 px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-300">
              <List className="h-3.5 w-3.5" />
              {isVi ? "MỤC LỤC NHANH" : "QUICK SECTION JUMP"}
            </div>
            <nav
              aria-label={isVi ? "Mục lục tài liệu" : "Document sections"}
              className="scroll-contain flex-1 space-y-1 overflow-y-auto p-3 font-mono text-[11px]"
            >
              {navHeadings.map((h) => (
                <button
                  key={h.slug}
                  type="button"
                  onClick={() => handleJumpToSection(h.slug)}
                  className={`block w-full border border-transparent px-2 py-1.5 text-left studio-transition hover:border-emerald-500/35 hover:bg-emerald-500/10 hover:text-emerald-200 ${
                    h.level === 3
                      ? "pl-4 text-[10px] text-slate-400"
                      : "font-semibold text-slate-200"
                  }`}
                >
                  {plainHeadingText(h.text)}
                </button>
              ))}
            </nav>
            <div className="border-t border-white/10 bg-[#04070C] px-4 py-2.5 font-mono text-[10px] text-slate-400">
              <div className="font-bold text-emerald-300">
                {isVi ? "4 TỆP MARKDOWN ĐỘC LẬP" : "4 STANDALONE MARKDOWN DOCS"}
              </div>
              <div className="mt-0.5 text-[9px] text-slate-500">
                Pure JSX Renderer · Zero HTML Injection
              </div>
            </div>
          </aside>

          <article
            ref={scrollPaneRef}
            className="scroll-contain min-w-0 flex-1 overflow-y-auto bg-[#080D14] px-4 py-5 sm:px-7 sm:py-6"
          >
            <div className="mx-auto max-w-[820px] space-y-4">
              {parsed.blocks.map((block, idx) => {
                const key = `${activeDoc.id}-b-${idx}`;
                switch (block.type) {
                  case "heading":
                    if (block.level === 1) {
                      return (
                        <h1
                          key={key}
                          data-doc-slug={block.slug}
                          className="border-b border-emerald-500/35 pb-2.5 font-mono text-lg font-extrabold tracking-tight text-white sm:text-xl"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h1>
                      );
                    }
                    if (block.level === 2) {
                      return (
                        <h2
                          key={key}
                          data-doc-slug={block.slug}
                          className="scroll-mt-3 border-l-2 border-emerald-400 pl-3 pt-2 font-mono text-sm font-bold uppercase tracking-wide text-emerald-200 sm:text-base"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h2>
                      );
                    }
                    if (block.level === 3) {
                      return (
                        <h3
                          key={key}
                          data-doc-slug={block.slug}
                          className="scroll-mt-3 pt-1 font-mono text-xs font-bold uppercase tracking-wider text-amber-300 sm:text-sm"
                        >
                          {renderInlineMarkdown(block.text, key)}
                        </h3>
                      );
                    }
                    return (
                      <h4
                        key={key}
                        data-doc-slug={block.slug}
                        className="scroll-mt-3 font-mono text-xs font-bold text-cyan-200"
                      >
                        {renderInlineMarkdown(block.text, key)}
                      </h4>
                    );

                  case "paragraph":
                    return (
                      <p key={key} className="text-sm leading-relaxed text-slate-200">
                        {renderInlineMarkdown(block.text, key)}
                      </p>
                    );

                  case "blockquote":
                    return (
                      <blockquote
                        key={key}
                        className="space-y-1 border-l-2 border-cyan-400 bg-[#0B141D] px-3.5 py-2.5 text-xs leading-relaxed text-slate-200"
                      >
                        {block.lines.map((line, lIdx) => (
                          <div key={`${key}-q-${lIdx}`}>
                            {renderInlineMarkdown(line, `${key}-q-${lIdx}`)}
                          </div>
                        ))}
                      </blockquote>
                    );

                  case "code":
                    return (
                      <div
                        key={key}
                        className="overflow-hidden border border-white/12 bg-[#04070C]"
                      >
                        <div className="flex items-center justify-between border-b border-white/10 bg-[#0A111A] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                          <span>{block.language}</span>
                          <span className="text-slate-500">CODE BLOCK</span>
                        </div>
                        <pre className="scroll-contain overflow-x-auto p-3.5 font-mono text-[11px] leading-relaxed text-emerald-200">
                          <code>{block.code}</code>
                        </pre>
                      </div>
                    );

                  case "ul":
                    return (
                      <ul key={key} className="space-y-1.5 text-sm leading-relaxed text-slate-200">
                        {block.items.map((item, itemIdx) => (
                          <li
                            key={`${key}-li-${itemIdx}`}
                            className={`flex items-start gap-2 ${item.nested ? "pl-5 text-xs text-slate-300" : ""}`}
                          >
                            <span
                              aria-hidden="true"
                              className="mt-2 h-1.5 w-1.5 shrink-0 bg-emerald-400"
                            />
                            <span className="min-w-0 flex-1">
                              {renderInlineMarkdown(item.text, `${key}-li-${itemIdx}`)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    );

                  case "ol":
                    return (
                      <ol key={key} className="space-y-1.5 text-sm leading-relaxed text-slate-200">
                        {block.items.map((item, itemIdx) => (
                          <li key={`${key}-ol-${itemIdx}`} className="flex items-start gap-2.5">
                            <span className="mt-0.5 min-w-[20px] shrink-0 font-mono text-xs font-bold text-emerald-300">
                              {itemIdx + 1}.
                            </span>
                            <span className="min-w-0 flex-1">
                              {renderInlineMarkdown(item, `${key}-ol-${itemIdx}`)}
                            </span>
                          </li>
                        ))}
                      </ol>
                    );

                  case "table":
                    return (
                      <div
                        key={key}
                        className="scroll-contain overflow-x-auto border border-white/12 bg-[#060A10]"
                      >
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-emerald-500/30 bg-[#0B131D] font-mono text-[10px] uppercase tracking-wider text-emerald-300">
                              {block.headers.map((head, hIdx) => (
                                <th key={`${key}-th-${hIdx}`} className="px-3 py-2 font-bold">
                                  {renderInlineMarkdown(head, `${key}-th-${hIdx}`)}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/8">
                            {block.rows.map((row, rIdx) => (
                              <tr
                                key={`${key}-tr-${rIdx}`}
                                className={rIdx % 2 === 0 ? "bg-[#070B11]" : "bg-[#0A1018]"}
                              >
                                {block.headers.map((_, cIdx) => (
                                  <td
                                    key={`${key}-td-${rIdx}-${cIdx}`}
                                    className="px-3 py-2 align-top text-slate-200"
                                  >
                                    {renderInlineMarkdown(
                                      row[cIdx] ?? "",
                                      `${key}-td-${rIdx}-${cIdx}`,
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );

                  case "hr":
                    return <hr key={key} className="border-white/10" />;

                  default:
                    return null;
                }
              })}
            </div>
          </article>
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
};

export default ProjectDocsDrawer;
