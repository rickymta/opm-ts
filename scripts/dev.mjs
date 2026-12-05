// Chạy server .NET + Vite cùng lúc; Ctrl+C tắt cả hai.
import { spawn, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline';

const isWin = process.platform === 'win32';
const args = process.argv.slice(2);
const clientOnly = args.includes('--client-only');
const viteArgs = args.filter((a) => a !== '--client-only');

let shuttingDown = false;
const children = [];

function pipeLines(stream, prefix, out) {
  createInterface({ input: stream }).on('line', (line) => out.write(`${prefix} ${line}\n`));
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.pid === undefined) return;
  try {
    if (isWin) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      /* đã thoát */
    }
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const c of children) killTree(c);
  setTimeout(() => process.exit(code), 300);
}

function warnNoServer(reason) {
  process.stdout.write(
    [
      `[server] CẢNH BÁO: ${reason}`,
      '[server] Client vẫn chạy nhưng cần server tại http://localhost:5080 (đặt biến môi trường TCH_API_URL nếu server ở địa chỉ khác).',
      '[server] Hãy chạy server riêng rồi dùng `npm run dev:client` nếu muốn chỉ chạy phần client.',
      '',
    ].join('\n'),
  );
}

function hasDotnet() {
  const r = spawnSync('dotnet', ['--version'], { stdio: 'ignore', shell: isWin });
  return !r.error && r.status === 0;
}

function start(name, command, cmdArgs, opts = {}) {
  const child = spawn(command, cmdArgs, {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: !isWin && opts.detached === true,
    shell: false,
  });
  children.push(child);
  pipeLines(child.stdout, `[${name}]`, process.stdout);
  pipeLines(child.stderr, `[${name}]`, process.stderr);
  return child;
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
process.on('exit', () => children.forEach(killTree));

if (!clientOnly) {
  if (!hasDotnet()) {
    warnNoServer('không tìm thấy `dotnet` (cần .NET SDK để chạy server).');
  } else {
    const server = start('server', 'dotnet', ['run', '--project', 'server/src/TramCongHuong.Api'], {
      detached: true,
    });
    server.on('error', (e) => warnNoServer(`không khởi động được server (${e.message}).`));
    server.on('exit', (code, signal) => {
      if (!shuttingDown) warnNoServer(`server đã dừng (mã ${code ?? signal}).`);
    });
  }
}

const client = start('client', process.execPath, ['node_modules/vite/bin/vite.js', ...viteArgs]);
client.on('exit', (code) => shutdown(code ?? 0));
