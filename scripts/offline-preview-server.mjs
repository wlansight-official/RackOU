import fs from 'node:fs';
import http from 'node:http';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.ts': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.json': 'application/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

function resolveTsFile(urlPath) {
  const rel = urlPath.replace(/^\/+/, '');
  const full = path.join(ROOT, rel);
  for (const c of [full, `${full}.ts`, path.join(full, 'index.ts')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

function transformTs(filePath) {
  let code = fs.readFileSync(filePath, 'utf8');
  // Strip CSS/fontsource side-effect imports (CSS loaded via <link> in offline HTML)
  code = code.replace(/^import\s+['"][^'"]+\.css['"];?\s*$/gm, '');
  // Rewrite relative imports so browser fetches explicit .ts or .json paths
  const dir = path.dirname(filePath);
  code = code.replace(
    /(from\s+['"]|import\s+['"])(\.\.?\/[^'"]+)(['"])/g,
    (match, pre, spec, post) => {
      if (spec.endsWith('.json') || spec.endsWith('.ts') || spec.endsWith('.js')) {
        return match;
      }
      const absBase = path.resolve(dir, spec);
      if (fs.existsSync(`${absBase}.ts`)) return `${pre}${spec}.ts${post}`;
      if (fs.existsSync(path.join(absBase, 'index.ts'))) return `${pre}${spec}/index.ts${post}`;
      return match;
    },
  );
  return stripTypeScriptTypes(code, { mode: 'transform' });
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/' || urlPath === '/index.html') {
    const rawHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    // Inject local custom stylesheet & Tailwind fallback utilities for offline test rendering
    const offlineCss = `
      <link rel="stylesheet" href="/src/styles/main.css" />
      <style>
        .min-h-dvh{min-height:100dvh}.w-full{width:100%}.max-w-\\[430px\\]{max-width:430px}.mx-auto{margin-left:auto;margin-right:auto}
        .flex{display:flex}.flex-col{flex-direction:column}.flex-1{flex:1 1 0%}.flex-wrap{flex-wrap:wrap}.items-center{align-items:center}
        .items-end{align-items:flex-end}.items-stretch{align-items:stretch}.justify-between{justify-content:space-between}
        .justify-center{justify-content:center}.justify-end{justify-content:flex-end}.grid{display:grid}
        .grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}
        .grid-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}.grid-cols-5{grid-template-columns:repeat(5,minmax(0,1fr))}
        .grid-cols-7{grid-template-columns:repeat(7,minmax(0,1fr))}.gap-1{gap:4px}.gap-1\\.5{gap:6px}.gap-2{gap:8px}.gap-3{gap:12px}.gap-4{gap:16px}.gap-5{gap:20px}
        .space-y-1>*+*{margin-top:4px}.space-y-1\\.5>*+*{margin-top:6px}.space-y-2>*+*{margin-top:8px}.space-y-2\\.5>*+*{margin-top:10px}.space-y-3>*+*{margin-top:12px}.space-y-4>*+*{margin-top:16px}
        .p-1{padding:4px}.p-1\\.5{padding:6px}.p-2{padding:8px}.p-2\\.5{padding:10px}.p-3{padding:12px}.p-4{padding:16px}.px-2{padding-left:8px;padding-right:8px}
        .px-2\\.5{padding-left:10px;padding-right:10px}.px-3{padding-left:12px;padding-right:12px}.px-5{padding-left:20px;padding-right:20px}.px-6{padding-left:24px;padding-right:24px}
        .py-1{padding-top:4px;padding-bottom:4px}.py-1\\.5{padding-top:6px;padding-bottom:6px}.py-2{padding-top:8px;padding-bottom:8px}.py-2\\.5{padding-top:10px;padding-bottom:10px}.py-3{padding-top:12px;padding-bottom:12px}.py-3\\.5{padding-top:14px;padding-bottom:14px}.py-6{padding-top:24px;padding-bottom:24px}.py-8{padding-top:32px;padding-bottom:32px}
        .rounded{border-radius:4px}.rounded-lg{border-radius:8px}.rounded-xl{border-radius:12px}.rounded-2xl{border-radius:16px}.rounded-t-2xl{border-top-left-radius:16px;border-top-right-radius:16px}
        .border{border-width:1px;border-style:solid}.border-2{border-width:2px;border-style:solid}.border-t{border-top-width:1px;border-top-style:solid}.border-t-2{border-top-width:2px;border-top-style:solid}.border-b{border-bottom-width:1px;border-bottom-style:solid}.border-dashed{border-style:dashed}
        .text-xs{font-size:12px;line-height:1.35}.text-sm{font-size:14px}.text-base{font-size:16px}.text-lg{font-size:18px}
        .font-bold{font-weight:700}.font-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.font-pixel{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
        .text-center{text-align:center}.text-left{text-align:left}.truncate{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .relative{position:relative}.absolute{position:absolute}.fixed{position:fixed}.inset-0{top:0;right:0;bottom:0;left:0}.z-10{z-index:10}.z-20{z-index:20}.z-40{z-index:40}.z-50{z-index:50}
        .overflow-y-auto{overflow-y:auto}.overflow-x-hidden{overflow-x:hidden}.overflow-hidden{overflow:hidden}.overflow-visible{overflow:visible}
        .hidden{display:none}.pointer-events-none{pointer-events:none}.shrink-0{flex-shrink:0}.min-w-0{min-width:0}.cursor-pointer{cursor:pointer}
        .h-2{height:8px}.h-2\\.5{height:10px}.h-7{height:28px}.h-8{height:32px}.h-9{height:36px}.h-11{height:44px}.h-12{height:48px}.h-28{height:112px}.h-auto{height:auto}.h-full{height:100%}
        .w-2\\.5{width:10px}.w-7{width:28px}.w-9{width:36px}.w-56{width:224px}.w-60{width:240px}.w-\\[74px\\]{width:74px}.max-h-\\[75dvh\\]{max-height:75dvh}.max-h-\\[80dvh\\]{max-height:80dvh}.max-h-\\[85dvh\\]{max-height:85dvh}.max-h-\\[88dvh\\]{max-height:88dvh}.max-h-\\[90dvh\\]{max-height:90dvh}
        .bg-black\\/75{background:rgba(0,0,0,0.75)}.bg-black\\/85{background:rgba(0,0,0,0.85)}.bg-black\\/90{background:rgba(0,0,0,0.9)}.bg-black\\/50{background:rgba(0,0,0,0.5)}
        .bg-\\[\\#041014\\]{background:#041014}.bg-\\[\\#0E0F0E\\]{background:#0E0F0E}.bg-\\[\\#090A09\\]{background:#090A09}.bg-\\[\\#181A19\\]{background:#181A19}.bg-\\[\\#121413\\]{background:#121413}.bg-\\[\\#0B1419\\]{background:#0B1419}.bg-\\[\\#071A21\\]{background:#071A21}.bg-\\[\\#FFB000\\]{background:#FFB000}.bg-\\[\\#FCA835\\]{background:#FCA835}.bg-\\[\\#3DFF86\\]{background:#3DFF86}.bg-\\[\\#00E7FC\\]{background:#00E7FC}.bg-\\[\\#A58CFF\\]{background:#A58CFF}.bg-\\[\\#FF4A3D\\]{background:#FF4A3D}
        .text-\\[\\#041014\\]{color:#041014}.text-\\[\\#0E0F0E\\]{color:#0E0F0E}.text-\\[\\#ECEFE9\\]{color:#ECEFE9}.text-\\[\\#9AA39C\\]{color:#9AA39C}.text-\\[\\#FFB000\\]{color:#FFB000}.text-\\[\\#FCA835\\]{color:#FCA835}.text-\\[\\#00E7FC\\]{color:#00E7FC}.text-\\[\\#3DFF86\\]{color:#3DFF86}.text-\\[\\#FF4A3D\\]{color:#FF4A3D}.text-\\[\\#FFD23F\\]{color:#FFD23F}.text-\\[\\#A58CFF\\]{color:#A58CFF}.text-white{color:#fff}
        .border-\\[\\#343A36\\]{border-color:#343A36}.border-\\[\\#FFB000\\]{border-color:#FFB000}.border-\\[\\#00E7FC\\]{border-color:#00E7FC}.border-\\[\\#3DFF86\\]{border-color:#3DFF86}.border-\\[\\#FF4A3D\\]{border-color:#FF4A3D}.border-\\[\\#FCA835\\]{border-color:#FCA835}
        button{color:inherit;background:transparent;border:none;cursor:pointer}
        button:disabled{opacity:0.45;cursor:not-allowed}
      </style>
    `;
    const patched = rawHtml.replace('</head>', `${offlineCss}</head>`);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(patched);
    return;
  }

  // Serve JSON as ES module
  if (urlPath.endsWith('.json')) {
    const jsonPath = path.join(ROOT, urlPath.replace(/^\/+/, ''));
    if (fs.existsSync(jsonPath)) {
      const content = fs.readFileSync(jsonPath, 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(`export default ${content};`);
      return;
    }
  }

  // Serve TypeScript stripped on-the-fly
  if (urlPath.startsWith('/src/') && !urlPath.endsWith('.css')) {
    const tsFile = resolveTsFile(urlPath);
    if (tsFile) {
      try {
        const js = transformTs(tsFile);
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        res.end(js);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(String(err));
      }
      return;
    }
  }

  // Serve static files from ROOT or public/
  const rel = urlPath.replace(/^\/+/, '');
  for (const candidate of [path.join(ROOT, rel), path.join(ROOT, 'public', rel)]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const ext = path.extname(candidate);
      let body = fs.readFileSync(candidate);
      if (ext === '.css') {
        body = Buffer.from(body.toString('utf8').replace(/@import\s+["']tailwindcss["'];?/g, '').replace(/@theme\s*\{[\s\S]*?\}/g, ''));
      }
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(body);
      return;
    }
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`RackÓU offline server listening on http://127.0.0.1:${PORT}`);
});
