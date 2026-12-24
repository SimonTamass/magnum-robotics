import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {errorStatuses as codes} from '../server/error-pages.mjs';

const gateway = new URL('../ops/hosted/gateway.php', import.meta.url);
const htaccess = readFileSync(new URL('../ops/hosted/htaccess', import.meta.url), 'utf8');

test('Apache uses local error documents, retains hosting tools and forwards unknown paths', () => {
  const documents = [...htaccess.matchAll(/^ErrorDocument (\d+) \/magnum-gateway\.php$/gm)];
  assert.deepEqual(documents.map(match => Number(match[1])), codes);
  const rules = htaccess.split(/\r?\n/).filter(line => line.startsWith('RewriteRule ') && line.endsWith('[END]'));
  const target = path => rules.find(line => new RegExp(line.split(' ')[1]).test(path))?.split(' ')[2];
  for (const path of ['.well-known/acme-challenge/a', 'stats/', 'error/403.html', 'magnum-gateway.php']) {
    assert.equal(target(path), '-', path);
  }
  for (const path of ['', 'ro/', 'login', 'register', 'admin/login', 'admin/api/state',
    '.well-known/oauth-authorization-server','.well-known/oauth-protected-resource/mcp','mcp','oauth/token',
    'api/challenge', '404.html', '503.html', 'error-other', 'missing/deep/page']) {
    assert.equal(target(path), 'magnum-gateway.php', path);
  }
  assert.match(htaccess, /RewriteCond %\{REQUEST_FILENAME\} !-f\s+RewriteCond %\{REQUEST_FILENAME\} !-d\s+RewriteRule \^ magnum-gateway\.php \[END\]/);
});

// Use a disposable document root without curl, a Node socket or network access.
const cgi = spawnSync('php-cgi', ['-n', '-v'], {encoding: 'utf8'});
const skip = !/PHP (?:8\.[1-9]|9\.)/.test(cgi.stdout) && 'Requires PHP CGI 8.1+';
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'magnum-gateway-'));
  t.after(() => rmSync(cwd, {recursive: true, force: true, maxRetries: 3}));
  const root = join(cwd, 'web');
  const home = join(cwd, 'private', 'magnum');
  const dist = join(home, 'current', 'dist');
  mkdirSync(root);
  mkdirSync(dist, {recursive: true});
  const script = join(root, 'magnum-gateway.php');
  copyFileSync(gateway, script);
  writeFileSync(join(home, 'host'), 'localhost');
  for (const code of codes) writeFileSync(join(dist, code + '.html'), 'MAGNUM ' + code);
  return (status, uri, options = {}) => {
    const result = spawnSync('php-cgi', ['-n', '-d', 'disable_functions=curl_init,exec'], {
      cwd, encoding: 'utf8', timeout: 5000,
      env: {
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        SCRIPT_FILENAME: script, SCRIPT_NAME: '/magnum-gateway.php',
        REDIRECT_STATUS: '200', REQUEST_METHOD: 'GET', REQUEST_URI: uri, HTTPS: 'on',
        HTTP_HOST: 'localhost', REMOTE_ADDR: '127.0.0.1', ...options
      }
    });
    assert.equal(result.status, 0, result.stderr);
    const [headers, body] = result.stdout.split(/\r?\n\r?\n/);
    assert.equal(Number(headers.match(/^Status: (\d+)/im)?.[1]), status, result.stdout);
    assert.match(headers, /^X-Robots-Tag: noindex, nofollow/im);
    assert.match(headers, /^Cache-Control: no-store/im);
    if (status >= 400) {
      assert.match(headers, /^Content-Security-Policy: .*script-src 'none'.*img-src data:/im);
      assert.match(headers, /^X-Content-Type-Options: nosniff/im);
    }
    return {headers, body};
  };
}

test('Apache errors and direct error URLs preserve each status without a running backend', {skip}, t => {
  const get = fixture(t);
  for (const code of codes) {
    const response = get(code, '/magnum-gateway.php', {REDIRECT_STATUS: String(code), REDIRECT_URL: '/bad'});
    assert.equal(response.body, 'MAGNUM ' + code);
    assert.match(response.headers, /^Content-Type: text\/html; charset=utf-8/im);
    assert.equal(get(code, '/' + code + '.html?ignored=1').body, response.body);
  }
  assert.equal(get(404, '/404.html', {REQUEST_METHOD: 'HEAD'}).body, '');
});

test('the bridge keeps host, method, URI, HTTPS and origin checks and handles outages', {skip}, t => {
  const get = fixture(t);
  const fallback = get(421, '/login?private=hidden', {HTTP_HOST: 'invalid'}).body;
  assert.match(fallback, /MAGNUM ROBOTICS/);
  assert.doesNotMatch(fallback, /hidden|<script/i);
  assert.equal(get(400, '/bad/../path').body, 'MAGNUM 400');
  assert.equal(get(405, '/admin/', {REQUEST_METHOD: 'PUT'}).body, 'MAGNUM 405');
  assert.equal(get(403, '/login', {HTTP_ORIGIN: 'null'}).body, 'MAGNUM 403');
  for (const path of ['/mcp','/oauth/token','/oauth/register','/oauth/revoke']) {
    assert.equal(get(403,path,{REQUEST_METHOD:'POST',HTTP_ORIGIN:'https://other.invalid'}).body,'MAGNUM 403');
    assert.equal(get(503,path,{REQUEST_METHOD:'POST'}).body,'MAGNUM 503');
  }
  for (const path of ['/admin/api/mcp-review','/admin/api/mcp-authorize','/mcp?x','/oauth/authorize'])
    assert.equal(get(403,path,{REQUEST_METHOD:'POST'}).body.includes('403'),true);
  assert.match(get(308, '/register', {HTTPS: 'off'}).headers, /^Location: https:\/\/localhost\/register/im);
  assert.equal(get(503, '/login?REDIRECT_STATUS=404', {HTTP_REDIRECT_STATUS: '404'}).body, 'MAGNUM 503');
});

test('local and redirected API errors, including the health check, remain JSON', {skip}, t => {
  const get = fixture(t);
  for (const path of ['/admin/api/login', '/api/challenge?lang=ro', '/healthz']) {
    const response = get(503, path);
    assert.match(response.headers, /^Content-Type: application\/json/im);
    assert.equal(JSON.parse(response.body).ok, false);
    const redirected = get(429, '/magnum-gateway.php', {REDIRECT_STATUS: '429', REDIRECT_URL: path});
    assert.equal(JSON.parse(redirected.body).status, 429);
  }
});
