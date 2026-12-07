import { spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { transformSync } from "esbuild";

type Severity = "ERROR" | "WARN";
type Category = "SYNTAX" | "RECURSION" | "TIMEOUT/LEAK" | "HOST-CONSOLE" | "API-LEAK";

interface AuditFinding {
  severity: Severity;
  category: Category;
  file: string;
  line: number;
  message: string;
}

const ROOT_DIR = process.cwd();
const IGNORE_DIRS = new Set(["node_modules", ".git", ".aistudio", "coverage"]);
const CODE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const SCAN_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".html",
  ".css",
  ".yml",
  ".yaml",
  ".md",
  ".sql",
]);

const findings: AuditFinding[] = [];

function addFinding(
  severity: Severity,
  category: Category,
  relFile: string,
  line: number,
  message: string
) {
  findings.push({ severity, category, file: relFile, line, message });
}

function walkFiles(dir: string, out: string[] = []): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, out);
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function toRel(fullPath: string): string {
  return path.relative(ROOT_DIR, fullPath).split(path.sep).join("/");
}

function getLineFromIndex(content: string, index: number): number {
  return content.slice(0, Math.max(0, index)).split("\n").length;
}

/**
 * Replaces comments and string literals with spaces while preserving newlines,
 * so regex/brace scans never false-trigger on comments or UI copy.
 */
function stripCommentsAndStringsPreservingLines(src: string): string {
  const out: string[] = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    const next = src[i + 1];

    // Single-line comment
    if (ch === "/" && next === "/") {
      while (i < n && src[i] !== "\n") {
        out.push(" ");
        i++;
      }
      continue;
    }

    // Multi-line comment
    if (ch === "/" && next === "*") {
      out.push(" ", " ");
      i += 2;
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) {
        out.push(src[i] === "\n" ? "\n" : " ");
        i++;
      }
      if (i < n) {
        out.push(" ", " ");
        i += 2;
      }
      continue;
    }

    // String / template literals
    if (ch === "'" || ch === '"' || ch === "`") {
      const quote = ch;
      out.push(" ");
      i++;
      while (i < n) {
        const c = src[i];
        if (c === "\\") {
          out.push(" ");
          i++;
          if (i < n) {
            out.push(src[i] === "\n" ? "\n" : " ");
            i++;
          }
          continue;
        }
        if (c === quote) {
          out.push(" ");
          i++;
          break;
        }
        out.push(c === "\n" ? "\n" : " ");
        i++;
      }
      continue;
    }

    out.push(ch);
    i++;
  }

  return out.join("");
}

function findMatchingBraceEnd(code: string, openBraceIdx: number): number {
  let depth = 0;
  for (let i = openBraceIdx; i < code.length; i++) {
    if (code[i] === "{") depth++;
    else if (code[i] === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return code.length - 1;
}

function findMatchingParenEnd(code: string, openParenIdx: number): number {
  let depth = 0;
  for (let i = openParenIdx; i < code.length; i++) {
    if (code[i] === "(") depth++;
    else if (code[i] === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return code.length - 1;
}

// ---------------------------------------------------------------------------
// 1. SYNTAX & TYPE CHECKS
// ---------------------------------------------------------------------------
function checkJsonFiles(allFiles: string[]) {
  const criticalJson = new Set(["package.json", "tsconfig.json", "metadata.json"]);
  for (const fullPath of allFiles) {
    const rel = toRel(fullPath);
    if (!rel.endsWith(".json") || rel.startsWith("dist/")) continue;
    try {
      const raw = fs.readFileSync(fullPath, "utf8");
      JSON.parse(raw);
    } catch (err) {
      addFinding(
        criticalJson.has(rel) ? "ERROR" : "WARN",
        "SYNTAX",
        rel,
        1,
        `Invalid JSON syntax: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
}

function checkSyntaxAndTypes(allFiles: string[]) {
  // 1A. Run `tsc --noEmit` across tsconfig-included code
  const tscBin = path.join(ROOT_DIR, "node_modules", ".bin", process.platform === "win32" ? "tsc.cmd" : "tsc");
  if (fs.existsSync(tscBin)) {
    const res = spawnSync(tscBin, ["--noEmit", "--pretty", "false"], {
      cwd: ROOT_DIR,
      encoding: "utf8",
    });
    if (res.status !== 0) {
      const combined = `${res.stdout || ""}\n${res.stderr || ""}`.trim();
      const lines = combined.split(/\r?\n/).filter(Boolean);
      let matchedAny = false;
      for (const lineText of lines) {
        const m = lineText.match(/^(.+?)\((\d+),\d+\):\s*error\s+TS\d+:\s*(.+)$/);
        if (m) {
          matchedAny = true;
          addFinding("ERROR", "SYNTAX", m[1].replace(/\\/g, "/"), Number(m[2]), m[3]);
        }
      }
      if (!matchedAny && combined) {
        addFinding("ERROR", "SYNTAX", "tsconfig.json", 1, lines[0]);
      }
    }
  }

  // 1B. Parse syntax of ALL .ts/.tsx/.js/.jsx files (including supabase/functions/* excluded by tsconfig)
  for (const fullPath of allFiles) {
    const rel = toRel(fullPath);
    if (rel.startsWith("dist/")) continue;
    const ext = path.extname(fullPath);
    if (!CODE_EXTENSIONS.has(ext)) continue;

    const loader =
      ext === ".tsx" ? "tsx" : ext === ".ts" ? "ts" : ext === ".jsx" ? "jsx" : "js";
    const content = fs.readFileSync(fullPath, "utf8");
    try {
      transformSync(content, { loader, sourcefile: rel });
    } catch (err) {
      const esErr = err as { errors?: Array<{ location?: { line?: number }; text?: string }>; message?: string };
      if (Array.isArray(esErr?.errors) && esErr.errors.length > 0) {
        for (const item of esErr.errors) {
          addFinding(
            "ERROR",
            "SYNTAX",
            rel,
            item.location?.line ?? 1,
            item.text || "Syntax parse error"
          );
        }
      } else {
        addFinding("ERROR", "SYNTAX", rel, 1, esErr?.message || String(err));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 2. RECURSION, INFINITE LOOP & TIMEOUT / RESOURCE LEAK ANALYSIS
// ---------------------------------------------------------------------------
function analyzeCodeSafetyAndTimeouts(fullPath: string) {
  const rel = toRel(fullPath);
  if (rel.startsWith("dist/") || rel === "scripts/code-audit.ts") return;
  const ext = path.extname(fullPath);
  if (!CODE_EXTENSIONS.has(ext)) return;

  const raw = fs.readFileSync(fullPath, "utf8");
  const stripped = stripCommentsAndStringsPreservingLines(raw);

  // 2A. Function call graph & self/mutual recursion detection
  interface FnInfo {
    name: string;
    line: number;
    bodyStart: number;
    bodyEnd: number;
    bodyCode: string;
    calls: Array<{ target: string; line: number }>;
  }

  const fns = new Map<string, FnInfo>();
  const fnPatterns = [
    /\bfunction\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*(?::\s*[^=>{]+)?\{/g,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\([^)]*\)\s*(?::\s*[^=>{]+)?=>\s*\{/g,
  ];

  for (const pat of fnPatterns) {
    let m: RegExpExecArray | null;
    while ((m = pat.exec(stripped)) !== null) {
      const name = m[1];
      const openIdx = stripped.indexOf("{", m.index + m[0].length - 1);
      if (openIdx === -1) continue;
      const closeIdx = findMatchingBraceEnd(stripped, openIdx);
      const bodyCode = stripped.slice(openIdx + 1, closeIdx);
      if (!fns.has(name)) {
        fns.set(name, {
          name,
          line: getLineFromIndex(raw, m.index),
          bodyStart: openIdx,
          bodyEnd: closeIdx,
          bodyCode,
          calls: [],
        });
      }
    }
  }

  for (const fn of fns.values()) {
    const callRegex = /\b([A-Za-z_$][\w$]*)\s*\(/g;
    let cm: RegExpExecArray | null;
    while ((cm = callRegex.exec(fn.bodyCode)) !== null) {
      const target = cm[1];
      if (fns.has(target)) {
        const line = getLineFromIndex(raw, fn.bodyStart + 1 + cm.index);
        fn.calls.push({ target, line });
      }
    }

    const selfCalls = fn.calls.filter((c) => c.target === fn.name);
    if (selfCalls.length > 0) {
      const hasBaseGuard = /\b(?:if|switch)\s*\([^)]*\)[\s\S]{0,160}\b(?:return|throw)\b|\?\s*[^:]+\s*:/.test(
        fn.bodyCode
      );
      if (!hasBaseGuard) {
        addFinding(
          "ERROR",
          "RECURSION",
          rel,
          selfCalls[0].line,
          `Function "${fn.name}" calls itself recursively without a conditional base-case return.`
        );
      }
    }
  }

  // Mutual recursion cycle detection via DFS
  const visited = new Set<string>();
  const stack = new Set<string>();
  const reportedCycles = new Set<string>();

  function dfs(current: string, trail: string[]) {
    if (stack.has(current)) {
      const start = trail.indexOf(current);
      const cycle = trail.slice(start);
      if (cycle.length > 1) {
        const key = [...cycle].sort().join("->");
        if (!reportedCycles.has(key)) {
          reportedCycles.add(key);
          const firstFn = fns.get(cycle[0]);
          addFinding(
            "WARN",
            "RECURSION",
            rel,
            firstFn?.line ?? 1,
            `Mutual recursion cycle detected: ${cycle.join(" -> ")} -> ${current}. Verify termination guard.`
          );
        }
      }
      return;
    }
    if (visited.has(current)) return;
    visited.add(current);
    stack.add(current);

    const fn = fns.get(current);
    if (fn) {
      for (const c of fn.calls) {
        if (c.target !== current) dfs(c.target, [...trail, current]);
      }
    }
    stack.delete(current);
  }

  for (const name of fns.keys()) {
    if (!visited.has(name)) dfs(name, []);
  }

  // 2B. Infinite while(true) / for(;;) loops
  const infLoopRegex = /\b(?:while\s*\(\s*true\s*\)|for\s*\(\s*;\s*;\s*\))\s*\{/g;
  let lm: RegExpExecArray | null;
  while ((lm = infLoopRegex.exec(stripped)) !== null) {
    const openIdx = stripped.indexOf("{", lm.index);
    const closeIdx = findMatchingBraceEnd(stripped, openIdx);
    const loopBody = stripped.slice(openIdx + 1, closeIdx);
    if (!/\b(?:break|return|throw)\b/.test(loopBody)) {
      addFinding(
        "ERROR",
        "RECURSION",
        rel,
        getLineFromIndex(raw, lm.index),
        "Infinite loop (`while (true)` / `for (;;)`) detected without `break`, `return`, or `throw`."
      );
    }
  }

  // 2C. React useEffect missing dependency array + setting state -> infinite render loop
  const effectRegex = /\buseEffect\s*\(/g;
  let em: RegExpExecArray | null;
  while ((em = effectRegex.exec(stripped)) !== null) {
    const openParen = stripped.indexOf("(", em.index);
    const closeParen = findMatchingParenEnd(stripped, openParen);
    const inner = stripped.slice(openParen + 1, closeParen);
    // Check if there is a top-level comma separating callback & deps array
    let depth = 0;
    let hasTopComma = false;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === "(" || ch === "{" || ch === "[") depth++;
      else if (ch === ")" || ch === "}" || ch === "]") depth--;
      else if (ch === "," && depth === 0) {
        hasTopComma = true;
        break;
      }
    }
    if (!hasTopComma && /\bset[A-Z]\w*\s*\(/.test(inner)) {
      addFinding(
        "ERROR",
        "RECURSION",
        rel,
        getLineFromIndex(raw, em.index),
        "useEffect() calls a state setter without a dependency array, causing an infinite re-render loop."
      );
    }
  }

  // 2D. Fetch calls missing AbortSignal / timeout
  const fetchRegex = /\bfetch\s*\(/g;
  let fm: RegExpExecArray | null;
  while ((fm = fetchRegex.exec(stripped)) !== null) {
    // Avoid matching definitions like function fetch(...)
    const prevSlice = stripped.slice(Math.max(0, fm.index - 12), fm.index);
    if (/\bfunction\s+$/.test(prevSlice) || /\.\s*$/.test(prevSlice)) continue;
    const openParen = stripped.indexOf("(", fm.index);
    const closeParen = findMatchingParenEnd(stripped, openParen);
    const argsText = stripped.slice(openParen + 1, closeParen);
    if (!/\bsignal\s*[:},]/.test(argsText)) {
      addFinding(
        "WARN",
        "TIMEOUT/LEAK",
        rel,
        getLineFromIndex(raw, fm.index),
        "fetch() call has no `signal` (AbortController / AbortSignal.timeout). Add a timeout so requests never hang indefinitely."
      );
    }
  }

  // 2E. Interval / EventListener leak balance
  const intervalMatches = stripped.match(/\bsetInterval\s*\(/g)?.length ?? 0;
  const clearMatches = stripped.match(/\bclearInterval\s*\(/g)?.length ?? 0;
  if (intervalMatches > clearMatches) {
    addFinding(
      "WARN",
      "TIMEOUT/LEAK",
      rel,
      1,
      `Found ${intervalMatches} setInterval() call(s) vs ${clearMatches} clearInterval() cleanup call(s).`
    );
  }

  const addEvtMatches = stripped.match(/\.addEventListener\s*\(/g)?.length ?? 0;
  const remEvtMatches = stripped.match(/\.removeEventListener\s*\(/g)?.length ?? 0;
  if (addEvtMatches > remEvtMatches) {
    addFinding(
      "WARN",
      "TIMEOUT/LEAK",
      rel,
      1,
      `Found ${addEvtMatches} addEventListener() call(s) vs ${remEvtMatches} removeEventListener() cleanup call(s).`
    );
  }
}

// ---------------------------------------------------------------------------
// 3. HOST-ONLY PRODUCTION CONSOLE ERROR CHECKS
// ---------------------------------------------------------------------------
function checkHostAndRuntimePitfalls(allFiles: string[]) {
  const viteConfigPath = path.join(ROOT_DIR, "vite.config.ts");
  if (fs.existsSync(viteConfigPath)) {
    const viteRaw = fs.readFileSync(viteConfigPath, "utf8");
    if (!viteRaw.includes("'./'") && !viteRaw.includes('"./"')) {
      addFinding(
        "WARN",
        "HOST-CONSOLE",
        "vite.config.ts",
        1,
        "Vite `base` is not set to `./`. Static subpath hosts like GitHub Pages (`user.github.io/repo/`) will log 404 console errors for JS/CSS chunks."
      );
    }
  }

  for (const fullPath of allFiles) {
    const rel = toRel(fullPath);
    if (rel.startsWith("dist/") || rel === "scripts/code-audit.ts") continue;
    if (!rel.startsWith("src/")) continue;
    const ext = path.extname(fullPath);
    if (!CODE_EXTENSIONS.has(ext)) continue;

    const raw = fs.readFileSync(fullPath, "utf8");
    const stripped = stripCommentsAndStringsPreservingLines(raw);

    let m: RegExpExecArray | null;

    // 1. process.env in browser code -> ReferenceError: process is not defined
    const procRegex = /\bprocess\.env\b/g;
    while ((m = procRegex.exec(stripped)) !== null) {
      addFinding(
        "ERROR",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        "`process.env` accessed in browser code (`src/`). Use `import.meta.env.VITE_*` to avoid `ReferenceError: process is not defined` on hosted builds."
      );
    }

    // 2. window.alert / confirm / open
    const dialogRegex = /\b(?:window\.)?(alert|confirm|open)\s*\(/g;
    while ((m = dialogRegex.exec(stripped)) !== null) {
      addFinding(
        "WARN",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        `\`${m[1]}()\` can be blocked by sandboxed iframes or popup blockers on hosted pages.`
      );
    }

    // 3. Unsafe DOM / code execution
    const xssRegex = /(\.innerHTML\s*=|\.outerHTML\s*=|document\.write\s*\(|dangerouslySetInnerHTML|\beval\s*\(|new\s+Function\s*\()/g;
    while ((m = xssRegex.exec(stripped)) !== null) {
      addFinding(
        "ERROR",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        `Unsafe dynamic HTML/code execution pattern (${m[1].trim()}) found.`
      );
    }

    // 4. Hardcoded non-localhost http:// URL in strings -> Mixed Content error on HTTPS hosts
    const httpRegex = /['"`]http:\/\/(?!localhost\b|127\.0\.0\.1\b|0\.0\.0\.0\b)[^'"`\s]+['"`]/g;
    while ((m = httpRegex.exec(raw)) !== null) {
      addFinding(
        "ERROR",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        `Insecure \`http://\` URL (${m[0]}) triggers Mixed Content blocked errors on HTTPS hosts like GitHub Pages.`
      );
    }

    // 5. Bare window.location.origin in auth redirects
    const originRedirectRegex = /redirect(?:To|Url)?\s*[:=]\s*window\.location\.origin(?!\s*\+\s*window\.location\.pathname)/g;
    while ((m = originRedirectRegex.exec(raw)) !== null) {
      addFinding(
        "WARN",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        "Auth redirect uses `window.location.origin` without `window.location.pathname`; OAuth/email links lose the repo subpath on GitHub Pages."
      );
    }

    // 6. Unguarded localStorage/sessionStorage
    const storageRegex = /\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem)\b/g;
    while ((m = storageRegex.exec(stripped)) !== null) {
      addFinding(
        "WARN",
        "HOST-CONSOLE",
        rel,
        getLineFromIndex(raw, m.index),
        `${m[1]}.${m[2]} used; verify it is wrapped in try/catch for restricted iframes or strict privacy browsers.`
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 4. AUTOMATED API & SECRET LEAK SCANNER
// ---------------------------------------------------------------------------
function decodeJwtRoleIfAny(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

function checkApiAndSecretLeaks(allFiles: string[]) {
  const gitignorePath = path.join(ROOT_DIR, ".gitignore");
  if (!fs.existsSync(gitignorePath)) {
    addFinding("ERROR", "API-LEAK", ".gitignore", 1, "Missing .gitignore! Local `.env` files may be pushed to GitHub.");
  } else {
    const gi = fs.readFileSync(gitignorePath, "utf8");
    if (!gi.includes(".env")) {
      addFinding("ERROR", "API-LEAK", ".gitignore", 1, "`.gitignore` does not ignore `.env*` files!");
    }
  }

  const secretPatterns: Array<{ name: string; regex: RegExp; severity: Severity }> = [
    { name: "OpenRouter API Key", regex: /\bsk-or-v1-[A-Za-z0-9]{20,}\b/g, severity: "ERROR" },
    { name: "Google / Gemini API Key", regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g, severity: "ERROR" },
    { name: "OpenAI / Stripe Secret Key", regex: /\bsk-(?:proj-|live-|test-)[A-Za-z0-9_-]{20,}\b/g, severity: "ERROR" },
    { name: "GitHub Access Token", regex: /\b(?:ghp|gho|ghu|ghs)_[A-Za-z0-9]{20,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, severity: "ERROR" },
    { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/g, severity: "ERROR" },
    { name: "Supabase Secret Key", regex: /\bsb_secret_[A-Za-z0-9_-]{16,}\b/g, severity: "ERROR" },
    { name: "Private Key Block", regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g, severity: "ERROR" },
  ];

  const allowedPathsForGoogleApiKey = [
    "dist/", // Firebase config is public by design
    "node_modules/",
  ];

  const badViteEnvRegex =
    /\bVITE_[A-Z0-9_]*(?:GEMINI|OPENROUTER|OPENAI|SECRET|SERVICE_ROLE|PRIVATE_KEY|PASSWORD|TOKEN)\b/g;

  for (const fullPath of allFiles) {
    const rel = toRel(fullPath);
    if (rel === "scripts/code-audit.ts") continue;

    const ext = path.extname(fullPath);
    const isEnvFile = path.basename(fullPath).startsWith(".env");
    if (!isEnvFile && !SCAN_EXTENSIONS.has(ext)) continue;

    if (isEnvFile && path.basename(fullPath) !== ".env.example") {
      const content = fs.readFileSync(fullPath, "utf8");
      if (/\bVITE_[A-Z0-9_]*(?:OPENROUTER|GEMINI|SECRET|SERVICE_ROLE)/i.test(content)) {
        addFinding(
          "ERROR",
          "API-LEAK",
          rel,
          1,
          "Secret key name prefixed with `VITE_` in local `.env`! Vite bundles all `VITE_*` vars into browser JS."
        );
      }
      continue;
    }

    const content = fs.readFileSync(fullPath, "utf8");

    for (const pat of secretPatterns) {
      let m: RegExpExecArray | null;
      pat.regex.lastIndex = 0;
      while ((m = pat.regex.exec(content)) !== null) {
        if (pat.name === "Google / Gemini API Key" && allowedPathsForGoogleApiKey.some((p) => rel.startsWith(p))) {
          continue;
        }
        addFinding(
          pat.severity,
          "API-LEAK",
          rel,
          getLineFromIndex(content, m.index),
          `Potential ${pat.name} literal found in source/artifact file!`
        );
      }
    }

    const jwtRegex = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
    let jm: RegExpExecArray | null;
    while ((jm = jwtRegex.exec(content)) !== null) {
      const role = decodeJwtRoleIfAny(jm[0]);
      if (role === "service_role") {
        addFinding(
          "ERROR",
          "API-LEAK",
          rel,
          getLineFromIndex(content, jm.index),
          "Supabase `service_role` JWT leaked in code! Service role bypasses RLS and must NEVER be committed or sent to clients."
        );
      }
    }

    let vm: RegExpExecArray | null;
    badViteEnvRegex.lastIndex = 0;
    while ((vm = badViteEnvRegex.exec(content)) !== null) {
      addFinding(
        "ERROR",
        "API-LEAK",
        rel,
        getLineFromIndex(content, vm.index),
        `Sensitive env var \`${vm[0]}\` uses \`VITE_\` prefix, which Vite exposes in public client JS bundles.`
      );
    }

    if (rel === "server.ts" || rel.startsWith("supabase/functions/")) {
      const leakEchoRegex =
        /res\.json\s*\([^)]*process\.env\.(?:OPENROUTER_API_KEY|GEMINI_API_KEY|SUPABASE_SERVICE_ROLE)/g;
      let lm: RegExpExecArray | null;
      while ((lm = leakEchoRegex.exec(content)) !== null) {
        addFinding(
          "ERROR",
          "API-LEAK",
          rel,
          getLineFromIndex(content, lm.index),
          "Server response directly reflects a secret `process.env` variable!"
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// RUN ALL CHECKS
// ---------------------------------------------------------------------------
function main() {
  console.log("Running automated Code, Host-Console & Secret-Leak Audit...\n");
  const allFiles = walkFiles(ROOT_DIR);

  checkJsonFiles(allFiles);
  checkSyntaxAndTypes(allFiles);
  for (const file of allFiles) {
    analyzeCodeSafetyAndTimeouts(file);
  }
  checkHostAndRuntimePitfalls(allFiles);
  checkApiAndSecretLeaks(allFiles);

  const errors = findings.filter((f) => f.severity === "ERROR");
  const warnings = findings.filter((f) => f.severity === "WARN");

  if (findings.length === 0) {
    console.log("PASS: 0 errors, 0 warnings across syntax, recursion, timeouts, host runtime, and API leaks.");
    process.exit(0);
  }

  for (const f of findings) {
    const tag = `[${f.severity}][${f.category}]`;
    console.log(`${tag} ${f.file}:${f.line} — ${f.message}`);
  }

  console.log(`\nSummary: ${errors.length} error(s), ${warnings.length} warning(s).`);
  if (errors.length > 0) {
    process.exit(1);
  }
}

main();
