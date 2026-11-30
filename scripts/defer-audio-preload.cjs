#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createBackupManager } = require('./write-backup.cjs');

const DEFAULT_ROOT = path.resolve(__dirname, '..');
const ACTIVE_DIRECTORIES = [
  'audio', 'css', 'fonts', 'images', 'img', 'js', 'pics', 'style',
  'easydialogs', 'kidsenglish', 'kidsenglish2', 'kidsenglish3',
  'begin1', 'begin2', 'begin3', 'begin4', 'begin5', 'begin6',
  'supereasy', 'easyread', 'eslread', 'people', 'essays',
];

function parseArgs(argv) {
  const args = { apply: false, root: DEFAULT_ROOT };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--apply') args.apply = true;
    else if (argv[index] === '--dry-run') args.apply = false;
    else if (argv[index] === '--root') {
      index += 1;
      if (!argv[index]) throw new Error('--root requires a path');
      args.root = path.resolve(argv[index]);
    } else if (argv[index] === '--help' || argv[index] === '-h') args.help = true;
    else throw new Error(`Unknown option: ${argv[index]}`);
  }
  return args;
}

function setPreloadNone(tag) {
  const attribute = /\s+preload(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i;
  if (attribute.test(tag)) return tag.replace(attribute, ' preload="none"');
  return tag.replace(/\s*\/?>$/, (end) => ` preload="none"${end}`);
}

function transformHtml(source) {
  let audioTags = 0;
  const transformed = source
    .split(/(<!--[\s\S]*?-->)/g)
    .map((part, index) => {
      if (index % 2 === 1) return part;
      return part.replace(/<audio\b[^>]*>/gi, (tag) => {
        audioTags += 1;
        return setPreloadNone(tag);
      });
    })
    .join('');
  return { source: transformed, audioTags, changed: transformed !== source };
}

function collectFiles(root) {
  const files = [];
  for (const relativeDirectory of ACTIVE_DIRECTORIES) {
    const directory = path.join(root, relativeDirectory);
    if (!fs.existsSync(directory)) continue;
    const pending = [directory];
    while (pending.length) {
      const current = pending.pop();
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        if (entry.name === '.git' || entry.name === '.backups' || entry.name === 'node_modules' || entry.name === '.playwright-cli') continue;
        const absolute = path.join(current, entry.name);
        if (entry.isDirectory()) pending.push(absolute);
        else if (entry.isFile() && /\.html?$/i.test(entry.name)) files.push(absolute);
      }
    }
  }
  return files.sort();
}

function main(argv = process.argv.slice(2)) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (error) {
    console.error(`ERROR: ${error.message}`);
    return 2;
  }
  if (args.help) {
    console.log('Usage: node scripts/defer-audio-preload.cjs [--dry-run|--apply] [--root PATH]');
    return 0;
  }
  if (!fs.statSync(args.root).isDirectory()) throw new Error(`Root must be a directory: ${args.root}`);
  const files = collectFiles(args.root);
  const plans = [];
  let audioTags = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    const result = transformHtml(source);
    audioTags += result.audioTags;
    if (result.changed) plans.push({ file, source: result.source });
  }
  const backups = args.apply && plans.length ? createBackupManager(args.root, 'defer-audio-preload') : null;
  for (const plan of plans) {
    if (!args.apply) continue;
    backups.backupBeforeWrite(plan.file);
    fs.writeFileSync(plan.file, plan.source);
  }
  console.log(`Mode: ${args.apply ? 'APPLY' : 'DRY-RUN'}`);
  console.log(`Root: ${args.root}`);
  console.log(`Scanned HTML files: ${files.length}`);
  console.log(`Audio tags: ${audioTags}`);
  console.log(`Changed files: ${plans.length}`);
  if (backups) console.log(`Backup: ${backups.runRoot}`);
  return 0;
}

if (require.main === module) process.exitCode = main();

module.exports = { ACTIVE_DIRECTORIES, collectFiles, parseArgs, setPreloadNone, transformHtml };
