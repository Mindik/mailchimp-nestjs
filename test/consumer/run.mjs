import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lock from '../../package-lock.json' with { type: 'json' };

// Run outside the repository so self-references and hoisted types cannot mask a broken tarball.
const dir = mkdtempSync(join(tmpdir(), 'mailchimp-consumer-'));
const npm = process.env.npm_execpath;
const pkg = lock.packages[''];
const archive = `mindik-mailchimp-nestjs-${pkg.version}.tgz`;

function run(args, cwd = dir) {
  execFileSync(process.execPath, args, { cwd, stdio: 'inherit' });
}

try {
  run([npm, 'pack', '--pack-destination', dir], process.cwd());

  const nodeMajor = process.versions.node.split('.')[0];
  const dependencies = {
    [pkg.name]: `file:./${archive}`,
    '@types/node': nodeMajor,
    typescript:
      process.env.TYPESCRIPT_CONSUMER_VERSION ||
      lock.packages['node_modules/typescript'].version,
  };
  for (const name of ['reflect-metadata', 'rxjs']) {
    dependencies[name] = lock.packages[`node_modules/${name}`].version;
  }
  for (const name of ['@nestjs/common', '@nestjs/core']) {
    dependencies[name] =
      process.env.NEST_CONSUMER_VERSION ||
      lock.packages[`node_modules/${name}`].version;
  }

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ private: true, type: 'module', dependencies }),
  );
  for (const name of ['main.ts', 'tsconfig.json']) {
    copyFileSync(join(import.meta.dirname, name), join(dir, name));
  }

  run([
    npm,
    'install',
    '--ignore-scripts',
    '--strict-peer-deps',
    '--no-audit',
    '--no-fund',
  ]);

  const nodeTypes = JSON.parse(
    readFileSync(join(dir, 'node_modules/@types/node/package.json'), 'utf8'),
  ).version;
  assert.equal(nodeTypes.split('.')[0], nodeMajor);
  console.log(
    `Testing ${archive} on Node.js ${process.versions.node} with @types/node ${nodeTypes}, NestJS ${dependencies['@nestjs/core']} and TypeScript ${dependencies.typescript}`,
  );

  const root = join(dir, 'node_modules', pkg.name);
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.deepEqual(Object.keys(manifest.dependencies), [
    '@mailchimp/mailchimp_transactional',
  ]);
  assert.deepEqual(readdirSync(root).sort(), [
    'LICENSE',
    'README.md',
    'dist',
    'package.json',
  ]);
  const dist = join(root, 'dist');
  for (const file of readdirSync(dist)) {
    assert.match(file, /^(index|mailchimp\.[a-z]+)\.(js|d\.ts)$/);
    assert.doesNotMatch(file, /\.(spec|test)\./);

    if (file.endsWith('.d.ts')) {
      // The private SDK factory signature must stay out of public declarations.
      const declaration = readFileSync(join(dist, file), 'utf8');
      assert.doesNotMatch(
        declaration,
        /@mailchimp\/mailchimp_transactional|\bunknown\b/,
      );
    }
  }

  run(['node_modules/typescript/bin/tsc']);
  run(['main.js']);

  if (process.env.NPM_PACK_DESTINATION) {
    copyFileSync(
      join(dir, archive),
      join(process.env.NPM_PACK_DESTINATION, archive),
    );
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
