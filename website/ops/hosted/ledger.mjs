// Operator-installed code, never loaded from uploaded website content.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, readdirSync, readlinkSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {validateReleaseInfo} from './release-info.mjs';

export const managed = /^releases\/auto-([a-f0-9]{40})-(\d{1,16})-(\d{1,6})$/;
const manual = /^releases\/([a-f0-9]{40})$/;
const saved = /^preview-(\d{13})-[a-zA-Z0-9]{6}$/;
const stat = p => lstatSync(p, {throwIfNoEntry:false});
const read = p => readFileSync(p,'utf8').trim();

export function revision(path) {
  const match = managed.exec(path) || manual.exec(path);
  assert(match && stat('releases')?.isDirectory() && stat(path)?.isDirectory(), 'Invalid release directory');
  assert(stat(path+'/REVISION')?.isFile() && read(path+'/REVISION') === match[1], 'Release ID mismatch');
  return match[1];
}

// Include the private executable runtime, public assets and relative paths.
// Record the trusted bytes at the switch, not when a user requests restoration.
export function fingerprint(path) {
  revision(path);
  const sum = createHash('sha256');
  function visit(base) {
    for (const name of readdirSync(base).sort()) {
      const file = base+'/'+name, info = lstatSync(file);
      if (info.isDirectory()) visit(file);
      else {
        assert(info.isFile() && info.nlink === 1, 'Unexpected link in release');
        const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
        sum.update(JSON.stringify([file.slice(path.length+1),info.mode & 0o777,hash]));
      }
    }
  }
  visit(path);
  return sum.digest('hex');
}

export function parseConfirmation(reply) {
  if (reply === 'confirm\n') return null; // Legacy operator protocol
  const match = /^meta ([A-Za-z0-9_-]+)\n(?:confirm\n)?$/.exec(reply);
  assert(match && reply.length <= 65544,'Deployment not confirmed');
  const bytes = Buffer.from(match[1],'base64url');
  assert.equal(bytes.toString('base64url'),match[1]);
  const data = validateReleaseInfo(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
  assert(data.github, 'Missing GitHub account');
  return data;
}

function available(name) {
  if (!saved.test(name)) return false;
  const dir = 'guard/backups/'+name;
  try {
    return stat(dir)?.isDirectory() && read(dir+'/.magnum-snapshot') === name &&
      ['admin.sqlite','preview-counts.sqlite'].every(f => {
        const s = stat(dir+'/'+f);
        return s?.isFile() && s.size > 0 && (!process.getuid || !(s.mode & 0o077));
      });
  } catch { return false; }
}

export function describe({after:event}) {
  const info = {backupAvailable:available(event._backup),active:false,restoreTarget:null};
  try {
    if (event.status === 'success' && readlinkSync('current') === event._target &&
        revision(event._target) === event.sha) {
      info.active = true;
      if (event._previousDigest && event._target !== event._previous &&
          revision(event._previous) === event.previous) info.restoreTarget = event.previous;
    }
  } catch { /* Missing or rotated release. Keep its historical entry visible. */ }
  return info;
}

function database(readOnly,fn) {
  const db = new DatabaseSync('state/admin.sqlite',{readOnly,timeout:3000});
  try { return fn(db); } finally { db.close(); }
}

function append(db, data, actor, stamp) {
  const display = actor?.name || (data.github ? '@'+data.github.login : 'Sistem');
  db.prepare(`INSERT INTO revisions
    (kind,entity,actorId,actor,stamp,before,after,source,passwordChanged,changes)
    VALUES ('deployment',1,?,?,?,'null',?,NULL,0,NULL)`)
    .run(actor?.id ?? null,display,stamp,JSON.stringify(data));
}

// Historical imports are an explicit operator task. They are never restore
// targets and never infer identity from Git author text or a user's email.
function seedHistory(db,before) {
  const file = 'guard/history-seed.json', meta = stat(file);
  if (!meta) return;
  assert(meta.isFile() && meta.nlink === 1 && meta.size <= 1024*1024);
  const entries = JSON.parse(read(file));
  assert(Array.isArray(entries) && entries.at(-1)?.sha === before);
  let time = 0;
  const seen = new Set();
  for (const row of entries) {
    const {stamp,sha,previous,run,attempt,backupAt,_backup} = row;
    assert(/^[a-f0-9]{40}$/.test(sha) && /^[a-f0-9]{40}$/.test(previous));
    assert(Number.isSafeInteger(stamp) && stamp > time && stamp <= Date.now());
    assert(Number(saved.exec(_backup)?.[1]) === backupAt && backupAt <= stamp);
    assert(/^[1-9]\d{0,15}$/.test(run) && /^[1-9]\d{0,5}$/.test(attempt));
    assert(!seen.has(run+'-'+attempt));
    seen.add(run+'-'+attempt);
    time = stamp;
    const info = validateReleaseInfo(row);
    assert(info.github);
    append(db,{...info,sha,previous,run,attempt,backupAt,source:'github',action:'deploy',
      status:'success',_backup},null,stamp);
  }
}

export function recordDeployment({target,previous,backup,info,restore,status,digest,previousDigest}) {
  const sha = revision(target), before = revision(previous);
  const match = managed.exec(target);
  const backupAt = Number(saved.exec(backup)?.[1]);
  assert(Number.isSafeInteger(backupAt) && available(backup),'Missing verified snapshot');
  const meta = info || {summary:'Publicare pe server',repo:'',files:[],authors:[],github:null,total:0};
  database(false, db => {
    db.exec('BEGIN IMMEDIATE');
    const last = db.prepare(`SELECT after FROM revisions WHERE kind='deployment'
      AND json_extract(after,'$.status')='success' ORDER BY id DESC LIMIT 1`).get();
    if (!last && status==='success') seedHistory(db,before);
    if (last) {
      const prior = JSON.parse(last.after);
      if (prior._target !== previous || prior._digest !== previousDigest) previousDigest = null;
    }
    let actor = restore?.actor;
    if (!restore && db.prepare("SELECT 1 FROM sqlite_schema WHERE name='deployment_attributions' AND type='table'").get()) {
      actor = db.prepare('SELECT actorId AS id,actor AS name FROM deployment_attributions WHERE sha=?').get(sha);
    }
    append(db,{
      ...meta,sha,previous:before,backupAt,status,
      action:restore ? 'rollback' : 'deploy',
      source:restore ? 'admin' : actor ? 'mcp' : meta.github ? 'github' : 'operator',
      run:restore ? null : match?.[2],attempt:restore ? null : match?.[3],
      _target:target,_previous:previous,_backup:backup,_digest:digest,_previousDigest:previousDigest
    },actor,Date.now());
    db.exec('COMMIT');
  });
}

// Re-evaluate the exact revision and account under the receiver lock. No HTTP
// parameter may supply a path, target SHA, GitHub identity or shell command.
export function rollbackPlan(request) {
  return database(true, db => {
    const row = db.prepare(`SELECT id,after FROM revisions WHERE kind='deployment'
      AND json_extract(after,'$.status')='success' ORDER BY id DESC LIMIT 1`).get();
    assert(row && row.id === request.id &&
      db.prepare('SELECT max(id) AS version FROM revisions').get().version === request.version,'Stale request');
    const actor = db.prepare('SELECT id,name FROM users WHERE id=? AND active=1 AND role=1').get(request.actorId);
    assert(actor, 'Administrator access required');
    const event = JSON.parse(row.after);
    assert(event.sha === request.currentSha && describe({after:event}).restoreTarget === event.previous);
    assert.equal(fingerprint(event._target),event._digest,'Active files changed');
    assert.equal(fingerprint(event._previous),event._previousDigest,'Previous files changed');
    return {actor,target:event._previous,previous:event._target,info:{
      repo:event.repo,summary:'Revenire la versiunea '+event.previous.slice(0,8),
      files:event.files,total:event.total,truncated:event.truncated,github:null,authors:[]
    }};
  });
}
