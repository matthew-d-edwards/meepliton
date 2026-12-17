// Runs every generator in turn.
const { execFileSync } = require('child_process');
for (const name of ['crazy-eights', 'hedgerows', 'ridge-lines', 'honeycomb-hollow'])
  execFileSync('node', [`${__dirname}/${name}.cjs`], { stdio: 'inherit' });
