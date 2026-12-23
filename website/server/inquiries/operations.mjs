import { pathToFileURL } from 'node:url';
import { verifySmtp } from './mail.mjs';
import { expireInquiries, inspectOutbox } from './storage.mjs';

export async function operation(args, env) {
  if (args.length === 1 && args[0] === 'monitor') return inspectOutbox(env);
  if (args.length === 1 && args[0] === 'smtp') return { alert: !await verifySmtp(env) };
  if (args[0] === 'retention' && (args.length === 1 || (args.length === 2 && args[1] === '--apply')))
    return expireInquiries(env, args.length === 2);
  throw new Error('Unknown operation');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await operation(process.argv.slice(2), process.env);
    console.log(JSON.stringify(result));
    if (result.alert) process.exitCode = 2;
  } catch {
    console.error('Operație refuzată sau serviciu indisponibil. Verifică parametrii, rolul și conexiunea.');
    process.exitCode = 1;
  }
}
