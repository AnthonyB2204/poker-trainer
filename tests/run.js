// Tiny test runner (no dependencies). Each *.test.js file runs in its own thread.
//   npm test              everything
//   npm test -- math      only files whose name contains "math"
import { readdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (isMainThread) {
  const only = process.argv[2] || '';
  const files = readdirSync(new URL('.', import.meta.url)).filter((f) => f.endsWith('.test.js') && f.includes(only)).sort();
  if (!files.length) throw new Error(`No test files match "${only}"`);
  const queue = [...files];
  let passed = 0;
  let failed = 0;
  const runFile = (file) => new Promise((resolve) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: file });
    let done = false;
    worker.on('message', (result) => {
      done = true;
      passed += result.passed;
      failed += result.failed;
      console.log([file, ...result.lines].join('\n'));
    });
    worker.on('error', (error) => { console.log(`${file}\n  FAIL to run: ${error.stack}`); });
    worker.on('exit', () => { if (!done) failed++; resolve(); });
  });
  const lane = async () => { while (queue.length) await runFile(queue.shift()); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, cpus().length - 1)) }, lane));
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
} else {
  const result = { passed: 0, failed: 0, lines: [] };
  globalThis.test = async (name, fn) => {
    try {
      await fn();
      result.passed++;
      result.lines.push(`  ok   ${name}`);
    } catch (error) {
      result.failed++;
      result.lines.push(`  FAIL ${name}\n       ${error.message}`);
    }
  };
  await import(`./${workerData}`);
  parentPort.postMessage(result);
}
