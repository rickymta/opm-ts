// Dùng bởi run.sh / run.ps1: Vite 8 không cho chạy hai phiên `vite dev` cùng một dự án (khoá ở node_modules/.vite/lock).
// Nếu đã có phiên dev đang sống cho thư mục này: in "<địa chỉ> (PID <n>)" và thoát mã 3. Ngược lại (kể cả khi không đọc được khoá): thoát 0.
import fs from 'node:fs';
import path from 'node:path';

const norm = (p) => {
  const s = p.replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? s.toLowerCase() : s;
};

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code !== 'ESRCH';
  }
}

try {
  const root = norm(fs.realpathSync(process.cwd()));
  const lockDir = path.resolve('node_modules/.vite/lock');
  for (const file of fs.readdirSync(lockDir)) {
    if (!file.endsWith('.json')) continue;
    let rec;
    try {
      rec = JSON.parse(fs.readFileSync(path.join(lockDir, file), 'utf8'));
    } catch {
      continue;
    }
    if (!rec || rec.command !== 'dev' || typeof rec.root !== 'string' || !Number.isInteger(rec.pid)) continue;
    if (norm(rec.root) !== root || rec.pid === process.pid || !alive(rec.pid)) continue;
    const url = rec.urls?.local?.[0] ?? rec.urls?.network?.[0] ?? 'không rõ địa chỉ';
    process.stdout.write(`${url} (PID ${rec.pid})\n`);
    process.exit(3);
  }
} catch {
  /* không có thư mục khoá hoặc không đọc được: coi như không có phiên nào */
}
process.exit(0);
