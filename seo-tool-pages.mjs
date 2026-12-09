// Build step: write a static HTML head for every /tools/<slug> page.
//
// The tool pages are a client-side React app behind a login guard, so search
// engines only ever saw the generic "MarketingTool.pro" title and description
// on all 314 tool URLs. After `vite build` this copies dist/index.html to
// dist/tools/<slug>/index.html and dist/tools/<slug>.html with a per-tool
// <title>, meta description, canonical and Open Graph / Twitter tags.
// The React app, scripts and styles are unchanged.
import fs from "node:fs";
import path from "node:path";

const SITE = "https://app.marketingtool.pro";
const BRAND = "MarketingTool.pro";

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

// Keep the description at or under `max` characters, cutting at a sentence
// end when possible, otherwise at a word boundary.
export function metaDescription(text, max = 155) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const sentence = cut.lastIndexOf(". ");
  if (sentence >= 80) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(" ");
  return cut.slice(0, space > 0 ? space : max).replace(/[,;:\-–—\s]+$/, "") + "…";
}

export function toolTitle(name) {
  const full = `${name} | ${BRAND}`;
  return full.length <= 60 ? full : String(name).slice(0, 60);
}

export function renderToolHtml(baseHtml, tool) {
  const url = `${SITE}/tools/${tool.slug}`;
  const title = esc(toolTitle(tool.name));
  const desc = esc(metaDescription(tool.description));
  const head = [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${BRAND}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${desc}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta name="twitter:card" content="summary" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${desc}" />`,
  ].join("\n    ");
  return baseHtml
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/i, "")
    .replace(/<title>[\s\S]*?<\/title>/i, head);
}

export default function seoToolPages({ toolsFile = "src/data/tools.json" } = {}) {
  let outDir = "dist";
  let root = process.cwd();
  return {
    name: "seo-tool-pages",
    apply: "build",
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const indexPath = path.join(outDir, "index.html");
      if (!fs.existsSync(indexPath)) return;
      const base = fs.readFileSync(indexPath, "utf8");
      const tools = JSON.parse(fs.readFileSync(path.resolve(root, toolsFile), "utf8"));
      let count = 0;
      for (const tool of tools) {
        if (!tool || !tool.slug || !/^[a-z0-9-]+$/.test(tool.slug)) continue;
        const html = renderToolHtml(base, tool);
        const dir = path.join(outDir, "tools", tool.slug);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, "index.html"), html);
        fs.writeFileSync(path.join(outDir, "tools", `${tool.slug}.html`), html);
        count += 1;
      }
      console.log(`[seo-tool-pages] wrote ${count} tool pages`);
    },
  };
}
