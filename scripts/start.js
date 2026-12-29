// `docusaurus start` serves a single language, which makes every other entry of the language menu a
// "Page Not Found". This starts one server per language and lets the default one proxy to the rest.
const {spawn} = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const {i18n} = require('../docusaurus.config.js');

const root = path.join(__dirname, '..');
const cli = require.resolve('@docusaurus/core/bin/docusaurus.mjs');
const args = process.argv.slice(2);
const children = [];

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const {port} = server.address();
      server.close(() => resolve(port));
    });
  });
}

function stop(code) {
  children.forEach((child) => child.kill('SIGTERM'));
  process.exit(code);
}

function start(locale, startArgs, env, stdio) {
  const child = spawn(process.execPath, [cli, 'start', ...startArgs], {
    cwd: root,
    env: {
      ...process.env,
      // Servers and builds overwrite each other's generated files if they share a directory.
      DOCUSAURUS_GENERATED_FILES_DIR_NAME: path.join('.docusaurus', `start-${locale}`),
      ...env,
    },
    stdio,
  });
  child.once('exit', (code) => stop(code ?? 1));
  children.push(child);
}

async function main() {
  const singleLocale = args.some((arg) => /^(-l|--locale)(=|$)/.test(arg));
  const locales = singleLocale ? [] : i18n.locales.filter((locale) => locale !== i18n.defaultLocale);
  const ports = {};

  for (const locale of locales) {
    ports[locale] = await freePort();
    start(
      locale,
      ['--locale', locale, '--host', '127.0.0.1', '--port', String(ports[locale]), '--no-open'],
      {},
      ['ignore', 'ignore', 'inherit'],
    );
  }

  start(singleLocale ? 'single' : i18n.defaultLocale, args, {DEV_LOCALE_PORTS: JSON.stringify(ports)}, 'inherit');
}

process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
main().catch((error) => {
  console.error(error);
  stop(1);
});
