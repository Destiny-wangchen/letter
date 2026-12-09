/* git push 走不通时（github.com 被卡但 api.github.com 可达），用 GitHub Trees API 提交
   用法：node tools/push-api.js "commit message" file1 file2 ... */
const { execFileSync } = require('child_process');
const fs = require('fs');

const REPO = 'Destiny-wangchen/letter';
const message = process.argv[2] || 'update';
const files = process.argv.slice(3);
if (!files.length) { console.error('no files given'); process.exit(1); }

function gh(args, input) {
  const full = input ? [...args, '--input', '-'] : args;
  return execFileSync('gh', ['api', ...full], {
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    input: input ? JSON.stringify(input) : undefined
  });
}

// 1. 当前分支 head
const ref = JSON.parse(gh([`repos/${REPO}/git/refs/heads/main`]));
const parentCommit = ref.object.sha;

// 2. 建 blob
const tree = files.map(f => {
  const content = fs.readFileSync(f, 'utf8');
  const blob = JSON.parse(gh([`repos/${REPO}/git/blobs`, '-X', 'POST'], {
    content, encoding: 'utf-8'
  }));
  console.log('blob', f, blob.sha.slice(0, 7));
  return { path: f, mode: '100644', type: 'blob', sha: blob.sha };
});

// 3. 建 tree（基于当前 tree）
const newTree = JSON.parse(gh([`repos/${REPO}/git/trees`, '-X', 'POST'], {
  base_tree: parentCommit, tree
}));

// 4. 建 commit
const commit = JSON.parse(gh([`repos/${REPO}/git/commits`, '-X', 'POST'], {
  message, tree: newTree.sha, parents: [parentCommit]
}));
console.log('commit', commit.sha.slice(0, 7));

// 5. 移动分支指针
gh([`repos/${REPO}/git/refs/heads/main`, '-X', 'PATCH'], { sha: commit.sha, force: false });
console.log('pushed to main');
