/**
 * Start an ngrok tunnel to the local backend (port 3000) via the Node API,
 * which works in non-interactive shells (the CLI needs a tty).
 *
 * Usage: NGROK_AUTHTOKEN=xxxx node scripts/start-ngrok.js
 * Prints the public https URL, then stays alive to hold the tunnel open.
 */
const ngrok = require('ngrok');

(async () => {
  try {
    await ngrok.kill(); // clear any stale agent/session from a prior run
    await ngrok.authtoken(process.env.NGROK_AUTHTOKEN);
    const url = await ngrok.connect({ proto: 'http', addr: 3000 });
    console.log('NGROK_PUBLIC_URL=' + url);
    console.log('Tunnel is live -> ' + url + ' -> http://localhost:3000');
    console.log('(leave this running)');
  } catch (e) {
    console.error('ngrok failed:', e.message || e);
    process.exit(1);
  }
})();

// Keep the process alive so the tunnel stays open.
setInterval(() => {}, 1 << 30);
