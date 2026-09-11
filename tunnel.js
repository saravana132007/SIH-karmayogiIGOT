const { spawn } = require('child_process');

function startTunnel() {
  console.log('📡 Launching Secure Public HTTPS Tunnel for port 4000...');
  const child = spawn('ssh', [
    '-o', 'StrictHostKeyChecking=no',
    '-o', 'ServerAliveInterval=15',
    '-o', 'ServerAliveCountMax=3',
    '-R', '80:127.0.0.1:4000',
    'serveo.net'
  ], {
    stdio: ['ignore', 'pipe', 'pipe']
  });

  function parseOutput(data) {
    const text = data.toString();
    const match = text.match(/https:\/\/[a-zA-Z0-9.-]+\.serveousercontent\.com/);
    if (match) {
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
    console.log(`Tunnel process exited with code ${code}. Reconnecting in 3s...`);
    setTimeout(startTunnel, 3000);
  });
}

startTunnel();
