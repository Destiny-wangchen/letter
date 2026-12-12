/* git push 走不通时（github.com 被卡但 api.github.com 可达），用 GitHub Trees API 提交
   用法：node tools/push-api.js "commit message" file1 file2 ... [--rm 要删的文件 ...]
   文本文件按 utf-8 上传；音频/图片等二进制按 base64 上传 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const REPO = 'Destiny-wangchen/letter';
const message = process.argv[2] || 'update';
const rest = process.argv.slice(3);
const rmAt = rest.indexOf('--rm');
const files = rmAt < 0 ? rest : rest.slice(0, rmAt);
const removed = rmAt < 0 ? [] : rest.slice(rmAt + 1);
if (!files.length && !removed.length) { console.error('no files given'); process.exit(1); }

const BINARY_EXT = new Set(['.mp3', '.wav', '.m4a', '.ogg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.pdf', '.zip']);

function isBinary(file) {
  if (BINARY_EXT.has(path.extname(file).toLowerCase())) return true;
  const buf = fs.readFileSync(file);
  return buf.includes(0);
}

function gh(args, input) {
  const full = input ? [...args, '--input', '-'] : args;
  return execFileSync('gh', ['api', ...full], {
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    input: input ? JSON.stringify(input) : undefined
  });
}

// 1. 当前分支 head
const ref = JSON.parse(gh([`repos/${REPO}/git/refs/heads/main`]));
const parentCommit = ref.object.sha;

// 2. 建 blob
const tree = files.map(f => {
  const binary = isBinary(f);
  const raw = fs.readFileSync(f);
  const payload = binary
    ? { content: raw.toString('base64'), encoding: 'base64' }
    : { content: raw.toString('utf8'), encoding: 'utf-8' };
  const blob = JSON.parse(gh([`repos/${REPO}/git/blobs`, '-X', 'POST'], payload));
  console.log('blob', f, blob.sha.slice(0, 7), binary ? '(base64)' : '');
  return { path: f.replace(/\\/g, '/'), mode: '100644', type: 'blob', sha: blob.sha };
});

// 3. 建 tree（基于当前 tree）
const newTree = JSON.parse(gh([`repos/${REPO}/git/trees`, '-X', 'POST'], {
  base_tree: parentCommit,
  tree: tree.concat(removed.map(f => ({ path: f.replace(/\\/g, '/'), mode: '100644', type: 'blob', sha: null })))
}));
removed.forEach(f => console.log('remove', f));

// 4. 建 commit
const commit = JSON.parse(gh([`repos/${REPO}/git/commits`, '-X', 'POST'], {
  message, tree: newTree.sha, parents: [parentCommit]
}));
console.log('commit', commit.sha.slice(0, 7));

// 5. 移动分支指针
gh([`repos/${REPO}/git/refs/heads/main`, '-X', 'PATCH'], { sha: commit.sha, force: false });
console.log('pushed to main');
