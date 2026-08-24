const target = process.argv[2] || 'http://localhost:3000/api/test/error';
const total = Number(process.argv[3] || 100);
const concurrency = Math.max(1, Number(process.argv[4] || 10));
let completed = 0;
let failed = 0;
let cursor = 0;
const started = Date.now();

async function worker() {
  while (true) {
    const current = cursor++;
    if (current >= total) return;
    try {
      const response = await fetch(target);
      if (!response.ok) failed += 1;
    } catch { failed += 1; }
    completed += 1;
    if (completed % 10 === 0 || completed === total) process.stdout.write(`\rRequests: ${completed}/${total}`);
  }
}

Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker)).then(() => {
  const seconds = (Date.now() - started) / 1000;
  console.log(`\nDone in ${seconds.toFixed(2)}s | RPS ${(total / seconds).toFixed(1)} | HTTP errors ${failed}`);
});