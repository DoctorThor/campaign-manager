const { contextBridge, ipcRenderer: i } = require('electron');
const call = n => (...a) => i.invoke(n, ...a);
contextBridge.exposeInMainWorld('desktop', {
  onCommand: f => { i.on('command', (_, c, ...a) => f(c, ...a)); }, closed: call('closed'), recording: call('recording'), setSecret: call('secret-set'), getSecret: call('secret-get'),
  ddb: call('ddb'), scribe: call('scribe'), shelf: call('shelf'), answer: call('answer'), backup: call('backup'), showBackups: call('show-backups'), update: call('update'), menu: call('menu')
});
