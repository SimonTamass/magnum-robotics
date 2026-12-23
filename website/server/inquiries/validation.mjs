import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

export const types = {
  oferta: { label: 'Ofertă', field: 'quantity', detail: 'Număr de unități' },
  demonstratie: { label: 'Demonstrație', field: 'place', detail: 'Locul demonstrației' },
  proiect: { label: 'Proiect', field: 'period', detail: 'Perioadă de implementare' },
  contact: { label: 'Contact general', field: 'subject', detail: 'Subiect' }
};

export function validEmail(value) {
  if (typeof value !== 'string' || value.length > 254) return false;
  const [user, domain, extra] = value.split('@');
  if (extra !== undefined || !user || user.length > 64 || !domain?.includes('.')) return false;
  return /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i.test(user) && !/^\.|\.$|\.\./.test(user)
    && domain.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part));
}

const testAddress = /@(?:example\.(com|net|org)|[a-z0-9.-]+\.test)$/i;
const maxLength = {
  name: 120, email: 254, company: 160, product: 160, application: 160, message: 2000,
  quantity: 6, place: 160, period: 120, subject: 160
};
const required = new Set(['name', 'email', 'message']);
const controls = /[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;

export function validate(input, catalog, mode) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      input.website !== '' || typeof input.tip !== 'string' || !Object.hasOwn(types, input.tip) ||
      typeof input.id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.id)) {
    return { error: 'invalid' };
  }

  const fields = ['name', 'email', 'company', 'product', 'application', 'message', types[input.tip].field];
  const allowed = new Set(['id', 'tip', 'token', 'answer', 'website', ...fields]);
  if (Object.keys(input).some(key => !allowed.has(key))) return { error: 'invalid' };

  const data = { tip: input.tip };
  const errors = new Set();
  for (const field of fields) {
    const raw = input[field] === undefined ? '' : input[field];
    const multiline = field === 'message';
    if (typeof raw !== 'string' || raw.length > maxLength[field]
        || controls.test(multiline ? raw.replace(/[\n\r\t]/g, '') : raw)) {
      errors.add(field);
      continue;
    }
    const value = raw.trim().replace(/\r\n?/g, '\n');
    if (required.has(field) && !value) errors.add(field);
    data[field] = value;
  }
  if (!validEmail(data.email) || (mode !== 'production' && !testAddress.test(data.email))) errors.add('email');
  if (data.quantity && !/^[1-9]\d{0,5}$/.test(data.quantity)) errors.add('quantity');
  for (const field of ['product', 'application']) {
    if (!data[field]) continue;
    const label = catalog[field].get(data[field]);
    if (!label) errors.add(field);
    else data[field + 'Name'] = label;
  }
  return errors.size ? { error: 'fields', fields: [...errors] } : { data };
}

// The answer never appears in the token. Bind each nonce to its client and expire
// it after 20 minutes. The database enforces single use across HTTP processes.
export function challenges(secret) {
  function sign(...parts) {
    return createHmac('sha256', secret).update(JSON.stringify(parts)).digest('base64url');
  }
  return {
    bucket: (scope, value, expires) => sign('limit', scope, value, expires),
    issue(client) {
      const a = randomInt(1, 10), b = randomInt(1, 10);
      const nonce = randomBytes(18).toString('base64url');
      const expires = Date.now() + 1200000;
      const signature = sign('challenge', nonce, expires, client, String(a + b));
      return { token: [nonce, expires, signature].join('.'), question: `Cât fac ${a} + ${b}?`, operands: [a, b] };
    },
    verify(client, token, answer) {
      if (typeof token !== 'string' || typeof answer !== 'string'
          || !/^[\w-]{24}\.\d{13}\.[\w-]{43}$/.test(token) || !/^\d{1,2}$/.test(answer)) return null;
      const [nonce, expires, signature] = token.split('.');
      if (Number(expires) < Date.now()) return null;
      const expected = sign('challenge', nonce, Number(expires), client, answer);
      return timingSafeEqual(Buffer.from(signature), Buffer.from(expected)) ? nonce : null;
    }
  };
}
