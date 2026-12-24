import { randomBytes, randomInt, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

export const permissions = {
  site: 'Főoldali szöveg szerkesztése',
  analytics: 'Statisztikák megtekintése',
  settings: 'Google Analytics beállítása',
  users: 'Felhasználók kezelése',
  roles: 'Szerepkörök és jogosultságok kezelése',
  history: 'Változások és korábbi adatok megtekintése',
  restore: 'Korábbi verziók visszaállítása'
};
export const owner = 1;
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function check(ok, message = 'Ehhez a művelethez nincs jogosultságod.', status = 403) {
  if (!ok) throw new Problem(status, message);
}
export function field(value, max, label) {
  check(typeof value === 'string' && value.trim().length && value.length <= max && !/[\x00-\x1f]/.test(value),
    'Ellenőrizd a következő mezőt – ' + label + '.', 422);
  return value.trim();
}
function identity(input) {
  const name = field(input.name,80,'Név');
  const email = field(input.email,254,'E-mail-cím').toLowerCase();
  check(/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email), 'Érvénytelen e-mail-cím.', 422);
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
    create.run('Rendszergazda', JSON.stringify(Object.keys(permissions)));
    create.run('Szerkesztő', JSON.stringify(['site','history']));
    create.run('Megtekintő', '[]');
  } else {
    // The protected owner role always includes newly introduced capabilities.
    db.prepare('UPDATE roles SET permissions=? WHERE id=? AND permissions<>?')
      .run(JSON.stringify(Object.keys(permissions)),owner,JSON.stringify(Object.keys(permissions)));
  }

  const empty = () => !db.prepare('SELECT 1 FROM users').get();
  const roleRow = row => row && {...row, permissions: JSON.parse(row.permissions), archived: !!row.archived};
  const userRow = row => row && {...row, active: !!row.active};
  const role = id => roleRow(db.prepare('SELECT * FROM roles WHERE id=?').get(id));
  const select = 'SELECT id,name,email,role,active FROM users';
  const user = id => userRow(db.prepare(select + ' WHERE id=?').get(id));
  const session = token => {
    const row = db.prepare('SELECT user FROM sessions WHERE token=? AND expires>?').get(digest(token), Date.now());
    const account = row && user(row.user);
    if (!account?.active) return null;
    const group = role(account.role);
    return {...account, roleName: group.name, permissions: group.permissions};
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
    if (!auth) check(me, 'Jelentkezz be újra.', 401);
    if (action === 'setup') check(empty(), 'A rendszergazdai fiók már létezik.', 409);
    if (registering) {
      check(!me);
      check(!empty(),'Az első beállítás még nem történt meg.',409);
      check(Object.keys(input).every(key=>['name','email','password'].includes(key)),'Érvénytelen mező.',422);
    }
    if (action === 'user') check(me.permissions.includes('users'));
    const changing = action === 'password' || (action === 'user' && input.password);
    if (!auth && !changing) return {};
    if (auth || action === 'password') {
      // Public requests must not exhaust the sign-in attempt budget.
      const recent = registering ? registrationAttempts : attempts;
      const now = Date.now();
      while (recent.length && recent[0]<=now-60000) recent.shift();
      check(recent.length < 10, 'Túl sok próbálkozás. Várj egy percet.', 429);
      recent.push(now);
    }
    check(running < 2, 'A szerver foglalt. Próbáld újra később.', 429);
    const applicant = registering ? identity(input) : undefined;
    running++;
    try {
      let verified;
      if (action === 'login' || action === 'password') {
        const login = action === 'login';
        const password = login ? input.password : input.current;
        const identifier = login ? input.email : me.email;
        const row = credential(identifier);
        check(typeof password === 'string' && password.length <= 256 && await matches(password,row?.password) && row.active,
          login ? 'Hibás azonosító vagy jelszó.' : 'Hibás jelenlegi jelszó.', 422);
        verified = {...row,identifier};
      }
      if (action === 'login') return {verified};
      check(typeof input.password === 'string' && input.password.trim().length >= 12 && input.password.length <= 256,
        'A jelszó hossza 12–256 karakter legyen.', 422);
      return {verified, applicant, password: await hash(input.password)};
    } finally { running--; }
  }
  function recheck(verified) {
    const row = credential(verified.identifier);
    check(row?.active && row.id === verified.id && row.password === verified.password, 'Jelentkezz be újra.', 401);
  }

  function canGrant(me, group) {
    return group && (group.id !== owner || me.role === owner) &&
      group.permissions.every(key => me.permissions.includes(key));
  }
  function register({name,email},passwordHash) {
    check(db.prepare('SELECT count(*) AS n FROM registrations').get().n < 100,'A várólista megtelt.',503);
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
    check(request,'A kérelem már nem vár elbírálásra. Frissítsd az oldalt.',409);
    if (approve) {
      check(input.role!==owner,'Regisztrációval nem adható rendszergazdai jogosultság.');
      return saveUser(me,{name:request.name,email:request.email,role:input.role,active:true},request.passwordHash);
    }
    db.prepare('DELETE FROM registrations WHERE id=?').run(input.id);
  }
  function saveUser(me, input, password, setup = false) {
    const before = input.id ? user(input.id) : null;
    const {name,email} = identity(input);
    check(typeof input.active === 'boolean' && Number.isSafeInteger(input.role), 'Hiányzó állapot vagy szerepkör.', 422);
    const group = role(input.role);
    check(group && !group.archived, 'Válassz elérhető szerepkört.', 422);
    if (!setup) {
      check(me.permissions.includes('users') && canGrant(me,group));
      if (before) check(canGrant(me,role(before.role)));
      if (before?.id === me.id) {
        check(!password && input.active && input.role === me.role,
          'Saját szerepköröd és állapotod nem módosítható. Jelszócseréhez használd a fiók menüjét.');
      }
    }
    check(!db.prepare('SELECT 1 FROM users WHERE email=? AND id<>?').get(email,before?.id ?? 0),
      'Az e-mail-cím már foglalt.',409);
    let id = before?.id;
    if (before) {
      db.prepare('UPDATE users SET name=?,email=?,role=?,active=? WHERE id=?')
        .run(name,email,group.id,+input.active,id);
      if (password) db.prepare('UPDATE users SET password=? WHERE id=?').run(password,id);
      if (before.active !== input.active || before.role !== group.id || password || before.email !== email) {
        db.prepare('DELETE FROM sessions WHERE user=?').run(id);
      }
    } else {
      check(!input.id && password, 'Az új fiókhoz jelszó szükséges.',422);
      id = db.prepare('INSERT INTO users (name,email,role,active,password) VALUES (?,?,?,?,?)')
        .run(name,email,group.id,+input.active,password).lastInsertRowid;
    }
    check(db.prepare('SELECT 1 FROM users WHERE active=1 AND role=?').get(owner),
      'Legalább egy aktív rendszergazda szükséges.',409);
    // A manually assigned address also invalidates any pending claim to it.
    db.prepare('DELETE FROM registrations WHERE email=?').run(email);
    return {before, after:user(id)};
  }

  function saveRole(me, input) {
    check(me.permissions.includes('roles'));
    const before = input.id ? role(input.id) : null;
    const name = field(input.name,60,'Szerepkör neve');
    check(!input.id || (before && before.id !== owner && before.id !== me.role && canGrant(me,before)));
    check(Array.isArray(input.permissions) && input.permissions.every(key => typeof key === 'string' && Object.hasOwn(permissions,key)),
      'Ismeretlen jogosultság.',422);
    const keys = Object.keys(permissions).filter(key => input.permissions.includes(key));
    check(canGrant(me,{permissions:keys}));
    check(!keys.includes('settings') || keys.includes('analytics'),'A mérés beállításához statisztikai hozzáférés is kell.',422);
    check(!keys.includes('restore') || (keys.includes('history') && keys.some(k => ['users','roles','site','settings'].includes(k))),
      'Visszaállításhoz előzményolvasás és legalább egy kezelési jog szükséges.',422);
    check(!db.prepare('SELECT 1 FROM roles WHERE name=? AND id<>?').get(name,before?.id ?? 0),
      'Ez a szerepkörnév már foglalt.',409);
    let id = before?.id;
    if (before) {
      check(typeof input.archived === 'boolean','Hiányzó állapot.',422);
      if (input.archived) check(!db.prepare('SELECT 1 FROM users WHERE role=?').get(id),
        'Előbb rendelj másik szerepkört a kapcsolódó fiókokhoz.',409);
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

  return {empty,session,issue,logout,prepare,recheck,register,review,saveUser,saveRole,changePassword,
    registrations: () => db.prepare('SELECT id,name,email,reference,stamp FROM registrations ORDER BY id').all(),
    users: () => db.prepare(select + ' ORDER BY active DESC,name').all().map(userRow),
    roles: () => db.prepare('SELECT * FROM roles ORDER BY id').all().map(roleRow)};
}
