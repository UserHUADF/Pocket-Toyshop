import fs from 'node:fs';
import path from 'node:path';

/**
 * 零依赖单文件打包脚本：
 * 将 Vite (SINGLEFILE=1, IIFE + 全资产内联) 输出的 dist/ 合并为双击 file:// 可玩的 CloudPop-Isles.html
 */
const root = process.cwd();
const distDir = path.join(root, 'dist');
const outFile = path.join(root, 'CloudPop-Isles.html');

let html = fs.readFileSync(path.join(distDir, 'index.html'), 'utf8');

// 1. 内联所有 CSS
html = html.replace(
  /<link\s+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_match, href) => {
    const cssPath = path.join(distDir, href.replace(/^\.\//, ''));
    const css = fs.readFileSync(cssPath, 'utf8');
    return `<style>\n${css}\n</style>`;
  },
);

// 2. 移除 head 中原有的 script 标签，并作为纯内联脚本放到 </body> 之前（确保 #app DOM 已就绪且兼容 file:// 双击）
const scripts = [];
html = html.replace(
  /^[ \t]*<script[^>]*src="([^"]+)"[^>]*><\/script>/gm,
  (_match, src) => {
    const jsPath = path.join(distDir, src.replace(/^\.\//, ''));
    let js = fs.readFileSync(jsPath, 'utf8');
    js = js.replace(/<\/script>/gi, '<\\/script>');
    scripts.push(js);
    return '';
  },
);

html = html.replace(
  '</body>',
  () => `${scripts.map(s => `<script>\n${s}\n</script>`).join('\n')}\n</body>`,
);

fs.writeFileSync(outFile, html, 'utf8');
const kb = (fs.statSync(outFile).size / 1024).toFixed(1);
console.log(`✓ 已生成单文件离线版 CloudPop-Isles.html (${kb} KB)`);
