// Only these reviewed status codes have a standalone Romanian document.
export const errorStatuses = Object.freeze([
  400, 401, 403, 404, 405, 408, 410, 413, 414, 429, 500, 502, 503, 504
]);

const documents = new Map(errorStatuses.map(code => ['/' + code + '.html', code]));
export const errorStatus = path => documents.get(path) ?? 0;

const signIn = '/admin/#autentificare';
const signUp = '/admin/#inregistrare';
export const accountAliases = Object.freeze({
  login: signIn, signin: signIn, 'sign-in': signIn, autentificare: signIn,
  register: signUp, signup: signUp, 'sign-up': signUp, inregistrare: signUp
});
