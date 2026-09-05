const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('📡 Launching Cloudflare Direct Tunnel for port 4000...');

const exePath = path.join(__dirname, 'cloudflared.exe');

if (!fs.existsSync(exePath)) {
  console.error('cloudflared.exe not found at:', exePath);
  process.exit(1);
}

const child = spawn(exePath, ['tunnel', '--url', 'http://127.0.0.1:4000'], {
  stdio: ['ignore', 'pipe', 'pipe']
});

let urlFound = false;

function parseOutput(data) {
  const text = data.toString();
  const match = text.match(/https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/);
  if (match && !urlFound) {
    urlFound = true;
    console.log('\n===============================================================');
    console.log('🚀 PUBLIC LIVE LINK (Direct HTTPS - No Passwords Needed):');
    console.log(`   🔗 URL: ${match[0]}`);
    console.log('   👥 100% shareable directly with teammates and all devices!');
    console.log('===============================================================\n');
  }
}

child.stdout.on('data', parseOutput);
child.stderr.on('data', parseOutput);

child.on('close', (code) => {
  console.log(`Tunnel process exited with code ${code}.`);
});
