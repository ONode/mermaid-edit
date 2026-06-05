const root = import.meta.dir.replace(/\/scripts$/, '');
const outdir = `${root}/dist`;

await Bun.$`rm -rf ${outdir}`.quiet();
await Bun.$`mkdir -p ${outdir}`.quiet();

const result = await Bun.build({
  entrypoints: [`${root}/index.html`],
  outdir,
  minify: true,
  target: 'browser',
  splitting: true,
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

await Bun.$`cp -r ${root}/public ${outdir}/public`.quiet();

console.log(`built ${result.outputs.length} files to dist/`);
