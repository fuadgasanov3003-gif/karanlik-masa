import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const PUBLIC_URL_FILE = path.join(ROOT, '.public-url.txt');

const PORT = process.env.PORT || '3001';

try {
  if (fs.existsSync(PUBLIC_URL_FILE)) fs.unlinkSync(PUBLIC_URL_FILE);
} catch {
  // ignore
}

function getWifiIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    const lower = name.toLowerCase();
    if (
      lower.includes('radmin') ||
      lower.includes('hamachi') ||
      lower.includes('urban') ||
      lower.includes('wsl') ||
      lower.includes('vethernet') ||
      lower.includes('docker') ||
      lower.includes('virtual')
    ) {
      continue;
    }
    for (const net of nets[name] || []) {
      if (
        net.family === 'IPv4' &&
        !net.internal &&
        !net.address.startsWith('26.') &&
        (net.address.startsWith('192.168.') || net.address.startsWith('10.'))
      ) {
        return net.address;
      }
    }
  }
  return null;
}

const isWin = process.platform === 'win32';
const tsxBin = path.join(ROOT, 'node_modules', '.bin', isWin ? 'tsx.cmd' : 'tsx');

let serverProc = null;
let tunnelProc = null;
let shuttingDown = false;
let currentUrl = null;

function startServer() {
  if (shuttingDown) return;
  console.log('[Karanlik Masa] Tek portlu tam sunucu baslatiliyor (port ' + PORT + ')...');
  serverProc = spawn(tsxBin, ['server/src/index.ts'], {
    cwd: ROOT,
    env: { ...process.env, PORT },
    stdio: 'inherit',
    shell: isWin,
  });
  serverProc.on('close', (code) => {
    if (!shuttingDown) {
      console.error(`[Sunucu] Beklenmedik kapanis (kod: ${code}), 2 saniye icinde yeniden baslatiliyor...`);
      setTimeout(startServer, 2000);
    }
  });
}

startServer();

function startServeoTunnel() {
  if (shuttingDown) return;
  console.log('[Karanlik Masa] Sabit oturumlu HTTPS internet tuneli aciliyor (serveo.net)...');

  tunnelProc = spawn(
    'ssh',
    [
      '-T',
      '-o',
      'StrictHostKeyChecking=no',
      '-o',
      'ServerAliveInterval=25',
      '-o',
      'ServerAliveCountMax=3',
      '-o',
      'ExitOnForwardFailure=yes',
      '-R',
      `80:127.0.0.1:${PORT}`,
      'serveo.net',
    ],
    {
      cwd: ROOT,
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  const handleOutput = (chunk) => {
    const text = chunk.toString();
    const match = text.match(
      /Forwarding HTTP traffic from (https:\/\/[a-z0-9.-]+\.(?:serveo\.net|serveousercontent\.com))/i
    );
    if (match && !match[1].includes('console.serveo.net') && match[1] !== currentUrl) {
      currentUrl = match[1];
      fs.writeFileSync(PUBLIC_URL_FILE, currentUrl, 'utf8');
      const wifiIp = getWifiIp();
      console.log('\n============================================================');
      console.log('  KARANLIK MASA CANLI — HER SEHIRDEN & TELEFONDAN ACIK!');
      console.log('============================================================');
      console.log(`  HER SEHIRDEN / 4.5G LINKI : ${currentUrl}`);
      if (wifiIp) {
        console.log(`  AYNI WI-FI LINKI          : http://${wifiIp}:${PORT}`);
      }
      console.log(`  BILGISAYARDAN LINK        : http://localhost:${PORT}`);
      console.log('============================================================\n');
    }
  };

  tunnelProc.stdout.on('data', handleOutput);
  tunnelProc.stderr.on('data', handleOutput);

  tunnelProc.on('close', () => {
    if (!shuttingDown) {
      console.log('[Tunel] Baglanti koptu, 3 saniye icinde otomatik yeniden aciliyor...');
      setTimeout(startServeoTunnel, 3000);
    }
  });
}

startServeoTunnel();

const cleanup = () => {
  shuttingDown = true;
  try {
    if (fs.existsSync(PUBLIC_URL_FILE)) fs.unlinkSync(PUBLIC_URL_FILE);
  } catch {
    // ignore
  }
  serverProc.kill();
  if (tunnelProc) tunnelProc.kill();
  process.exit(0);
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
