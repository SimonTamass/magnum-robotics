import {execFileSync, spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';

const config = Object.fromEntries(readFileSync(new URL('../../../ssh.env',import.meta.url),'utf8')
  .split(/\r?\n/).flatMap(line=>{
    const found = /^SSH_([A-Z_]+)=(.+)$/.exec(line);
    return found ? [[found[1],found[2].trim()]] : [];
  }));
if (!/^[\w.-]+$/.test(config.HOST || '') || !/^[\w.-]+$/.test(config.USER || '') ||
    !/^\d{1,5}$/.test(config.PORT || '') || !config.KEY_PATH || !config.KNOWN_HOSTS) {
  throw Error('Ellenőrizd a projekt ssh.env beállításait.');
}
const args = ['-p',config.PORT,'-i',config.KEY_PATH,'-o','IdentitiesOnly=yes',
  '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile='+config.KNOWN_HOSTS,
  '-o','BatchMode=yes','-o','ConnectTimeout=12','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3'];
const destination = config.USER+'@'+config.HOST;
const path = execFileSync('ssh',[...args,destination,'head -1 /private/magnum/web-root.txt'],
  {encoding:'utf8',windowsHide:true}).trim();
if (!/^\/(?:[A-Za-z0-9_-]+\/)*private\/magnum$/.test(path)) throw Error('Hibás alkalmazásútvonal.');
const child = spawn('ssh',[...args,'-o','ExitOnForwardFailure=yes','-N','-L',
  '127.0.0.1:4322:'+path+'/app.sock',destination],{windowsHide:true,stdio:'inherit'});
child.on('exit',code=>{process.exitCode=code ?? 1;});
process.on('SIGINT',()=>child.kill());
console.log('MAGNUM Robotics | http://127.0.0.1:4322/admin/ | Leállítás Ctrl+C');
