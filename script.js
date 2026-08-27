const fs = require('fs');

let code = fs.readFileSync('scripts/worker.mjs', 'utf8').replace(/\r\n/g, '\n');

const target1 = `  // Fallback: HTTP download with 2-hour timeout
  console.log(\`[download] HTTP fetch: \${url}\`);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2 * 60 * 60 * 1000); // 10 minutes

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok || !res.body) throw new Error(\`download failed \${res.status} \${url}\`);

    const total = Number(res.headers.get('content-length') || 0);
    let received = 0;`.replace(/\r\n/g, '\n');

const replacement1 = `  // Check if we already have partial data for resume
  let existingBytes = 0;
  try {
    const statSync = require('fs').statSync;
    if (statSync(dest).isFile()) {
      existingBytes = statSync(dest).size;
    }
  } catch (e) {
    // File doesn't exist yet, start from 0
  }

  // Fallback: HTTP download with 2-hour timeout
  console.log(existingBytes > 0 
    ? \`[download] HTTP fetch RESUME from \${existingBytes}: \${url}\` 
    : \`[download] HTTP fetch: \${url}\`);
    
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2 * 60 * 60 * 1000); // 2 hours

  try {
    const headers = {};
    if (existingBytes > 0) {
      headers['Range'] = \`bytes=\${existingBytes}-\`;
    }

    const res = await fetch(url, { headers, signal: controller.signal });
    
    // 206 Partial Content is expected when resuming. 416 means we already have the whole file.
    if (existingBytes > 0 && res.status === 416) {
      console.log(\`[download] Already completely downloaded.\`);
      return; 
    }
    
    if (!res.ok || !res.body) {
      throw new Error(\`download failed \${res.status} \${url}\`);
    }

    // Determine total file size (Content-Length on a 206 is just the remaining length)
    const contentRange = res.headers.get('content-range');
    const total = contentRange 
      ? Number(contentRange.split('/')[1]) // e.g. "bytes 100-200/500" -> 500
      : Number(res.headers.get('content-length') || 0) + existingBytes;
      
    let received = existingBytes;`.replace(/\r\n/g, '\n');


if (code.includes(target1)) {
    code = code.split(target1).join(replacement1);
    code = code.replace(/\n/g, '\r\n');
    fs.writeFileSync('scripts/worker.mjs', code);
    console.log("Success replacing blocks");
} else {
    console.log("Failed to find target");
}
