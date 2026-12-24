import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

export const permissions = {
  site: 'Editarea textului de pe pagina principală',
  content: 'Propunerea și aprobarea textelor pentru pagini și catalog prin MCP',
  analytics: 'Vizualizarea statisticilor',
  settings: 'Configurarea Google Analytics',
  users: 'Gestionarea utilizatorilor',
  roles: 'Gestionarea rolurilor și a permisiunilor',
  history: 'Consultarea istoricului modificărilor',
  restore: 'Restaurarea versiunilor anterioare'
};
export const owner = 1;
// New owner capabilities apply to live requests. Rewriting the stored seed
// would revoke existing connections and delete pending proposals on upgrade.
export const rolePermissions = (id,stored) => id===owner ? Object.keys(permissions) : JSON.parse(stored);
const defaults = [
  {id:owner, old:'Rendszergazda', name:'Administrator', keys:Object.keys(permissions)},
  {id:2, old:'Szerkesztő', name:'Editor', keys:['site','history']},
  {id:3, old:'Megtekintő', name:'Observator', keys:[]}
];
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function check(ok, message = 'Nu ai permisiunea de a efectua această acțiune.', status = 403) {
  if (!ok) throw new Problem(status, message);
}
export function field(value, max, label) {
  check(typeof value === 'string' && value.trim().length && value.length <= max && !/[\x00-\x1f]/.test(value),
    'Verifică câmpul „' + label + '”.', 422);
  return value.trim();
}
function identity(input) {
  const name = field(input.name,80,'Nume');
  const email = field(input.email,254,'Adresă de e-mail').toLowerCase();
  check(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email), 'Introdu o adresă de e-mail validă.', 422);
  return {name,email};
}
const derive = promisify(scrypt);
const random = () => randomBytes(32).toString('hex');
const digest = value => createHash('sha256').update(value).digest('hex');
async function hash(password, salt = random()) {
  const key = await derive(password, salt, 64, {N: 131072, r: 8, p: 1, maxmem: 160 * 1024 ** 2});
  return salt + '.' + key.toString('hex');
}
async function matches(password, stored) {
  const result = await hash(password, stored?.split('.')[0]);
  return !!stored && timingSafeEqual(Buffer.from(result), Buffer.from(stored));
}

export function accounts(db) {
  const create = db.prepare('INSERT INTO roles (name,permissions) VALUES (?,?)');
  if (!db.prepare('SELECT 1 FROM roles').get()) {
    for (const {name,keys} of defaults) create.run(name,JSON.stringify(keys));
  }

  // Translate only the original seed values. Never rewrite a stored name or an audit record on login.
  const otherRole = db.prepare('SELECT 1 FROM roles WHERE name=? AND id<>?');
  function displayRole(role) {
    if (!role) return role;
    const seed = defaults.find(d=>d.id===role.id && d.old===role.name);
    if (!seed) return role;
    const name = otherRole.get(seed.name,role.id) ? seed.name+' (implicit)' : seed.name;
    return {...role,name};
  }
  const empty = () => !db.prepare('SELECT 1 FROM users').get();
  const roleRow = row => row && {...row, permissions: rolePermissions(row.id,row.permissions), archived: !!row.archived};
  const userRow = row => row && {...row, active: !!row.active};
  const role = id => roleRow(db.prepare('SELECT * FROM roles WHERE id=?').get(id));
  const select = 'SELECT id,name,email,role,active FROM users';
  const user = id => userRow(db.prepare(select + ' WHERE id=?').get(id));
  const session = token => {
    const row = db.prepare('SELECT user FROM sessions WHERE token=? AND expires>?').get(digest(token), Date.now());
    const account = row && user(row.user);
    if (!account?.active) return null;
    const group = role(account.role);
    return {...account, roleName: displayRole(group).name, permissions: group.permissions};
  };
  const logout = token => db.prepare('DELETE FROM sessions WHERE token=?').run(digest(token));
  function issue(id, oldToken) {
    logout(oldToken);
    db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
    const token = random();
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), id, Date.now()+8*3600000);
    return token;
  }

  function credential(identifier) {
    if (typeof identifier !== 'string' || identifier.length > 254 || /[\x00-\x1f]/.test(identifier)) return;
    const value = identifier.trim();
    if (value.includes('@')) {
      return db.prepare('SELECT id,password,active FROM users WHERE email=?').get(value.toLowerCase());
    }
    // Display names are not unique. Only the original account can use its name while it owns the site.
    if (/^[A-Za-z0-9._-]{3,64}$/.test(value)) {
      return db.prepare('SELECT id,password,active FROM users WHERE id=1 AND role=? AND name=? COLLATE NOCASE')
        .get(owner,value);
    }
  }

  // Password work runs outside the SQLite write lock. Re-check the credential
  // and the caller's live permissions inside the transaction before writing.
  let running = 0;
  const attempts = [], registrationAttempts = [];
  async function prepare(action, input, token) {
    const registering = action === 'register';
    const auth = action === 'login' || action === 'setup' || registering;
    const me = session(token);
    if (!auth) check(me, 'Autentifică-te din nou.', 401);
    if (action === 'setup') check(empty(), 'Contul de administrator există deja.', 409);
    if (registering) {
      check(!me);
      check(!empty(),'Configurarea inițială nu a fost finalizată.',409);
      check(Object.keys(input).every(key=>['name','email','password'].includes(key)),'Câmp nevalid.',422);
    }
    if (action === 'user') check(me.permissions.includes('users'));
    const confirm = action === 'password' || action === 'rollback';
    const changing = action === 'user' && input.password;
    if (!auth && !confirm && !changing) return {};
    if (auth || confirm) {
      // Public requests must not exhaust the sign-in attempt budget.
      const recent = registering ? registrationAttempts : attempts;
      const now = Date.now();
      while (recent.length && recent[0]<=now-60000) recent.shift();
      check(recent.length < 10, 'Prea multe încercări. Așteaptă un minut.', 429);
      recent.push(now);
    }
    check(running < 2, 'Serverul este ocupat. Încearcă din nou mai târziu.', 429);
    const applicant = registering ? identity(input) : undefined;
    running++;
    try {
      let verified;
      if (action === 'login' || confirm) {
        const login = action === 'login';
        const password = login ? input.password : input.current;
        const identifier = login ? input.email : me.email;
        const row = credential(identifier);
        check(typeof password === 'string' && password.length <= 256 && await matches(password,row?.password) && row.active,
          login ? 'Datele de autentificare sunt incorecte.' : 'Parola actuală este incorectă.', 422);
        verified = {...row,identifier};
      }
      if (action === 'login' || action === 'rollback') return {verified};
      check(typeof input.password === 'string' && input.password.trim().length >= 12 && input.password.length <= 256,
        'Parola trebuie să conțină între 12 și 256 de caractere.', 422);
      return {verified, applicant, password: await hash(input.password)};
    } finally { running--; }
  }
  function recheck(verified) {
    const row = credential(verified.identifier);
    check(row?.active && row.id === verified.id && row.password === verified.password, 'Autentifică-te din nou.', 401);
  }

  function canGrant(me, group) {
    return group && (group.id !== owner || me.role === owner) &&
      group.permissions.every(key => me.permissions.includes(key));
  }
  function register({name,email},passwordHash) {
    check(db.prepare('SELECT count(*) AS n FROM registrations').get().n < 100,'Lista de așteptare este plină.',503);
    // This receipt is for out-of-band comparison only. A duplicate gets a fresh
    // number, never the existing request's reference or any account details.
    const reference = randomInt(1000000000,10000000000);
    db.prepare(`INSERT INTO registrations (name,email,passwordHash,reference,stamp)
      SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM users WHERE email=?)
      ON CONFLICT(email) DO NOTHING`).run(name,email,passwordHash,reference,Date.now(),email);
    return {reference};
  }
  function review(me,input,approve) {
    check(me.role===owner && me.permissions.includes('users'));
    const request = db.prepare('SELECT name,email,passwordHash FROM registrations WHERE id=?').get(input.id ?? null);
    check(request,'Cererea nu mai este în așteptare. Reîncarcă pagina.',409);
    if (approve) {
      check(input.role!==owner,'Nu poți acorda drepturi de administrator la înregistrare.');
      return saveUser(me,{name:request.name,email:request.email,role:input.role,active:true},request.passwordHash);
    }
    db.prepare('DELETE FROM registrations WHERE id=?').run(input.id);
  }
  function saveUser(me, input, password, setup = false) {
    const before = input.id ? user(input.id) : null;
    const {name,email} = identity(input);
    check(typeof input.active === 'boolean' && Number.isSafeInteger(input.role), 'Lipsește starea contului sau rolul.', 422);
    const group = role(input.role);
    check(group && !group.archived, 'Alege un rol disponibil.', 422);
    if (!setup) {
      check(me.permissions.includes('users') && canGrant(me,group));
      if (group.permissions.includes('content') && (!before || before.role!==group.id || (!before.active && input.active))) {
        check(me.role===owner);
      }
      if (before) check(canGrant(me,role(before.role)));
      if (before?.id === me.id) {
        check(!password && input.active && input.role === me.role,
          'Nu îți poți schimba rolul sau starea contului. Pentru a schimba parola, deschide „Contul meu”.');
      }
    }
    check(!db.prepare('SELECT 1 FROM users WHERE email=? AND id<>?').get(email,before?.id ?? 0),
      'Adresa de e-mail este deja folosită.',409);
    let id = before?.id;
    if (before) {
      db.prepare('UPDATE users SET name=?,email=?,role=?,active=? WHERE id=?')
        .run(name,email,group.id,+input.active,id);
      if (password) db.prepare('UPDATE users SET password=? WHERE id=?').run(password,id);
      if (before.active !== input.active || before.role !== group.id || password || before.email !== email) {
        db.prepare('DELETE FROM sessions WHERE user=?').run(id);
      }
    } else {
      check(!input.id && password, 'Introdu o parolă pentru contul nou.',422);
      id = db.prepare('INSERT INTO users (name,email,role,active,password) VALUES (?,?,?,?,?)')
        .run(name,email,group.id,+input.active,password).lastInsertRowid;
    }
    check(db.prepare('SELECT 1 FROM users WHERE active=1 AND role=?').get(owner),
      'Trebuie să existe cel puțin un administrator activ.',409);
    // A manually assigned address also invalidates any pending claim to it.
    db.prepare('DELETE FROM registrations WHERE email=?').run(email);
    return {before, after:user(id)};
  }

  function saveRole(me, input) {
    check(me.permissions.includes('roles'));
    const before = input.id ? role(input.id) : null;
    const label = field(input.name,60,'Denumirea rolului');
    const name = before && displayRole(before).name===label ? before.name : label;
    check(!input.id || (before && before.id !== owner && before.id !== me.role && canGrant(me,before)));
    check(Array.isArray(input.permissions) && input.permissions.every(key => typeof key === 'string' && Object.hasOwn(permissions,key)),
      'Permisiune necunoscută.',422);
    const keys = Object.keys(permissions).filter(key => input.permissions.includes(key));
    check(canGrant(me,{permissions:keys}));
    if (keys.includes('content')) {
      check(me.role===owner);
      check(keys.includes('site'),'Pentru textele paginilor și ale catalogului este necesar și dreptul de editare a introducerii.',422);
    }
    check(!keys.includes('settings') || keys.includes('analytics'),'Pentru a configura măsurarea ai nevoie și de acces la statistici.',422);
    check(!keys.includes('restore') || (keys.includes('history') && keys.some(k => ['users','roles','site','settings'].includes(k))),
      'Pentru restaurare ai nevoie de acces la istoric și de cel puțin o permisiune de administrare.',422);
    check(!otherRole.get(name,before?.id ?? 0),
      'Există deja un rol cu această denumire.',409);
    let id = before?.id;
    if (before) {
      check(typeof input.archived === 'boolean','Lipsește starea rolului.',422);
      if (input.archived) check(!db.prepare('SELECT 1 FROM users WHERE role=?').get(id),
        'Mai întâi, atribuie un alt rol conturilor care folosesc acest rol.',409);
      db.prepare('UPDATE roles SET name=?,permissions=?,archived=? WHERE id=?').run(name,JSON.stringify(keys),+input.archived,id);
      db.prepare('DELETE FROM sessions WHERE user IN (SELECT id FROM users WHERE role=?)').run(id);
    } else {
      id = create.run(name,JSON.stringify(keys)).lastInsertRowid;
    }
    return {before, after:role(id)};
  }

  function changePassword(me,password) {
    check(password);
    db.prepare('UPDATE users SET password=? WHERE id=?').run(password,me.id);
    db.prepare('DELETE FROM sessions WHERE user=?').run(me.id);
    const profile = user(me.id);
    return {before:profile,after:profile};
  }

  return {empty,displayRole,session,issue,logout,prepare,recheck,register,review,saveUser,saveRole,changePassword,
    registrations: () => db.prepare('SELECT id,name,email,reference,stamp FROM registrations ORDER BY id').all(),
    users: () => db.prepare(select + ' ORDER BY active DESC,name').all().map(userRow),
    roles: () => db.prepare('SELECT * FROM roles ORDER BY id').all().map(roleRow)};
}
