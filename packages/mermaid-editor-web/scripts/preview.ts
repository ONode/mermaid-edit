const distDir = `${import.meta.dir.replace(/\/scripts$/, '')}/dist`;

Bun.serve({
  port: 4174,
  async fetch(req) {
    const url = new URL(req.url);
    let path = url.pathname === '/' ? '/index.html' : url.pathname;
    const file = Bun.file(`${distDir}${path}`);
    if (await file.exists()) {
      return new Response(file);
    }
    return new Response('Not found', { status: 404 });
  },
});

console.log(`preview: http://localhost:4174`);
