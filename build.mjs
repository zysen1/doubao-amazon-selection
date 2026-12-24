import sharp from 'sharp'
import { build } from 'vite'
import { appendFile, readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
const outputs = await build({
  publicDir: false,
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    cssCodeSplit: false,
    minify: 'esbuild',
    lib: { entry: 'main.jsx', formats: ['iife'], name: 'Picker', fileName: () => 'app.js', cssFileName: 'style' },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
})

// Keep license texts with the code in both the plugin and the standalone HTML.
// Rollup reports the modules that survived tree shaking, including transitive
// dependencies. Read each bundled package's installed license, not a guessed SPDX label.
const dirs = new Set()
for (const output of [outputs].flat()) {
  for (const file of output.output) {
    if (file.type !== 'chunk') continue
    for (const id of Object.keys(file.modules)) {
      const match = id.replace(/^\0/, '').match(/^(.+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//)
      if (match) dirs.add(match[1])
    }
  }
}
const notices = [await readFile('LICENSE', 'utf8'), await readFile('THIRD_PARTY_NOTICES.md', 'utf8')]
for (const dir of [...dirs].sort()) {
  const { name, version } = JSON.parse(await readFile(dir + '/package.json', 'utf8'))
  const license = await readFile(dir + '/LICENSE', 'utf8')
  notices.push(name + '@' + version + '\n\n' + license)
}
await appendFile('dist/app.js', '\n/*!\n' + notices.join('\n---\n\n').replaceAll('*/', '* /') + '\n*/\n')
// Homepage tiles render at about 300 px. Ship a 2x asset for these cards.
const webp = await sharp('assets/products.webp').resize(1800,600).webp({quality:78}).toBuffer()
await writeFile('dist/cases.webp', webp)
const head =
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>跨境电商选品</title><meta name="viewport" content="width=device-width,initial-scale=1">'
const body = '</head><body><div id="root"></div><img hidden id="covers" alt="" src="'
const tail = '</body></html>'
await writeFile(
  'dist/index.html',
  head +
    '<link rel="stylesheet" href="./style.css">' +
    body +
    './cases.webp"><script defer src="./app.js"></script>' +
    tail,
)
await mkdir('release', { recursive: true })
await writeFile(
  'release/跨境电商选品预览.html',
  head +
    '<style>' +
    (await readFile('dist/style.css', 'utf8')) +
    '</style>' +
    body +
    'data:image/webp;base64,' +
    webp.toString('base64') +
    '"><script>' +
    (await readFile('dist/app.js', 'utf8')).replace(/<\/script/gi, '<\\/script') +
    '</script>' +
    tail,
)
