import { setTimeout as delay } from 'node:timers/promises';
const until = async (read, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await read();
    if (value) return value;
    await delay(800);
  }
  throw Error('condition timed out');
};
const pages = async () => {
  try { return await (await fetch('http://127.0.0.1:19287/json/list')).json(); } catch { return []; }
};
const ws = await until(async () => {
  for (const p of (await pages()).filter(x => x.type === 'page' && x.url.startsWith('file:'))) {
    const socket = new WebSocket(p.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
    return socket;
  }
}, 90000);
let id = 0;
const evaluate = expression => new Promise((ok, fail) => {
  const messageId = ++id;
  const receive = e => {
    const r = JSON.parse(e.data);
    if (r.id !== messageId) return;
    ws.removeEventListener('message', receive);
    if (r.result?.exceptionDetails || r.error) fail(Error('app call failed'));
    else ok(r.result.result.value);
  };
  ws.addEventListener('message', receive);
  ws.send(JSON.stringify({id:messageId,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
});
const version = await until(() => evaluate('window.milagre?.getAppVersion?.()'),60000);
console.log('App version:',version);
if (process.argv[2] === 'after') {
  if (version !== process.env.TARGET_VERSION) throw Error('app version differs from downloaded version');
} else {
  if (version !== '0.234.0-beta.7') throw Error('wrong starting version');
  console.log('Initial channel:', await evaluate('window.milagre.getReleaseChannel()'));
  const initial = await evaluate('window.milagre.checkForUpdates()');
  console.log('Initial check:', initial.status, initial.version);
  await evaluate('window.milagre.setReleaseChannel("beta")');
  await evaluate('window.milagre.checkForUpdates()');
  let last;
  const ready = await until(async () => {
    const state = await evaluate('window.milagre.getUpdateState()');
    if (state.status !== last) { console.log('Beta check:',state.status,state.version); last = state.status; }
    if (state.status === 'error') throw Error(state.error);
    return state.status === 'downloaded' && state;
  },120000);
  const { appendFileSync } = await import('node:fs');
  appendFileSync(process.env.GITHUB_ENV,'TARGET_VERSION='+ready.version+'\n');
  await evaluate('void window.milagre.installUpdate(); true');
  console.log('Installation requested for', ready.version);
}
ws.close();
