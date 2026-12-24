// Detect changes that the restricted upload cannot install. A separate
// operator must review and install these components before updating the pin.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

const paths = ['admin/', 'server/', 'ops/hosted/run.mjs', 'ops/hosted/gateway.php',
  'ops/hosted/htaccess', 'ops/hosted/receiver.mjs', 'ops/hosted/verify-site.mjs',
  'ops/hosted/activate.mjs', 'ops/hosted/snapshot.mjs', 'ops/hosted/ledger.mjs',
  'ops/hosted/rollback.mjs', 'ops/hosted/release-info.mjs'];
const index = execFileSync('git', ['ls-files', '--stage', '-z', '--', ...paths]);
const mailer = JSON.parse(readFileSync('package-lock.json')).packages['node_modules/nodemailer'];
const digest = createHash('sha256').update(index).update(mailer.integrity).digest('hex');
console.log('Hosted runtime fingerprint', digest);
if (digest !== readFileSync('ops/hosted/runtime.sha256', 'utf8').trim()) {
  throw Error('Hosted runtime changed. Operator installation and verification required before updating runtime.sha256.');
}
