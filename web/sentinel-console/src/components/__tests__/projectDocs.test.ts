import { describe, expect, it } from "vitest";
import {
  PROJECT_DOCS_CATALOG,
  parseMarkdownDocument,
} from "../ProjectDocsDrawer";

const EMOJI_OR_DINGBAT_RE =
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]|\p{Extended_Pictographic}/u;

const FORBIDDEN_HTML_INJECTION_RE =
  /<\s*(script|iframe|object|embed)\b|on(?:error|load|click)\s*=|javascript\s*:/i;

describe("Wave 18 Standalone Project Documentation Dossier & Pure JSX Parser", () => {
  it("loads all 4 standalone markdown docs non-empty with unique content and required filenames", () => {
    expect(PROJECT_DOCS_CATALOG).toHaveLength(4);

    const expectedFilenames = [
      "docs/01-project-overview.md",
      "docs/02-user-guide.md",
      "docs/03-tech-architecture.md",
      "docs/04-engineering-skills.md",
    ];
    expect(PROJECT_DOCS_CATALOG.map((d) => d.filename)).toEqual(expectedFilenames);

    const uniqueBodies = new Set<string>();
    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(doc.content.trim().length, `${doc.filename} too short`).toBeGreaterThanOrEqual(3000);
      expect(doc.tabLabelEn.trim().length).toBeGreaterThan(0);
      expect(doc.tabLabelVi.trim().length).toBeGreaterThan(0);
      uniqueBodies.add(doc.content);
    }
    expect(uniqueBodies.size).toBe(4);
  });

  it("verifies factual codebase sections across all 4 bilingual markdown files", () => {
    const [overview, guide, arch, skills] = PROJECT_DOCS_CATALOG;

    for (const token of ["OWASP", "LLM01", "ASI01", "MCP", "Canary", "EU AI Act", "Living World"]) {
      expect(overview.content, `overview missing ${token}`).toContain(token);
    }

    for (const token of [
      "Tunnel Hero",
      "Cutaway",
      "Safe Traffic",
      "Prompt Attack",
      "PII Redact",
      "Zero-Leak Lock",
      "SARIF",
      "Policy Sandbox",
    ]) {
      expect(guide.content, `guide missing ${token}`).toContain(token);
    }

    for (const token of [
      "react",
      "three",
      "fastapi",
      "AirlockGateShockwaveGLSL",
      "VaultSectionCutawayGLSL",
      "StudioStageRuntime",
      "PointLight",
      "CSP",
    ]) {
      expect(arch.content, `arch missing ${token}`).toContain(token);
    }

    for (const token of [
      "Solution Architect",
      "SHA-256",
      "Merkle",
      "GLSL",
      "SwiftShader",
      "CI/CD",
    ]) {
      expect(skills.content, `skills missing ${token}`).toContain(token);
    }
  });

  it("enforces zero UI emojis, zero dingbats, and zero HTML injection tags across all 4 docs", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      expect(
        EMOJI_OR_DINGBAT_RE.test(doc.content),
        `Forbidden emoji/dingbat detected in ${doc.filename}`,
      ).toBe(false);
      expect(
        EMOJI_OR_DINGBAT_RE.test(doc.tabLabelEn) || EMOJI_OR_DINGBAT_RE.test(doc.tabLabelVi),
        `Forbidden emoji/dingbat detected in tab labels for ${doc.filename}`,
      ).toBe(false);
      expect(
        FORBIDDEN_HTML_INJECTION_RE.test(doc.content),
        `Forbidden HTML injection pattern detected in ${doc.filename}`,
      ).toBe(false);
    }
  });

  it("parses headings, tables, fenced code blocks, lists, and BOM/CRLF cleanly", () => {
    for (const doc of PROJECT_DOCS_CATALOG) {
      const parsed = parseMarkdownDocument(doc.content);
      expect(parsed.blocks.length).toBeGreaterThanOrEqual(8);
      const sectionHeadings = parsed.headings.filter((h) => h.level === 2);
      expect(sectionHeadings.length, `${doc.filename} missing H2 sections`).toBeGreaterThanOrEqual(3);
    }

    const archParsed = parseMarkdownDocument(PROJECT_DOCS_CATALOG[2].content);
    expect(archParsed.blocks.some((b) => b.type === "table")).toBe(true);
    expect(archParsed.blocks.some((b) => b.type === "code")).toBe(true);
    expect(archParsed.blocks.some((b) => b.type === "blockquote")).toBe(true);

    const bomSample = "\uFEFF# Title\r\n\r\n## Section A\r\n\r\n- Item 1\r\n1. Step 1\r\n";
    const parsedBom = parseMarkdownDocument(bomSample);
    expect(parsedBom.headings.map((h) => h.text)).toEqual(["Title", "Section A"]);
    expect(parsedBom.blocks.some((b) => b.type === "ul")).toBe(true);
    expect(parsedBom.blocks.some((b) => b.type === "ol")).toBe(true);
  });
});
