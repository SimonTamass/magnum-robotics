// Run from the website root. Only the derived WebP files enter public/.
// Conversion is deliberately separate from serving and from publication approval.
import { strict as assert } from 'node:assert';
import { lstat, open, readFile, writeFile, mkdir, rename, mkdtemp, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { webpDimensions } from './check-data.mjs';

async function regular(path) {
  try {
    assert((await lstat(path)).isFile(), 'Expected a regular file: '+path);
    return true;
  } catch (error) {
    if (error.code==='ENOENT') return false;
    throw error;
  }
}

export async function importPhoto(root, input, id, alt, flags=[]) {
  const directory=join(root,'reports');
  await mkdir(directory,{recursive:true});
  assert((await lstat(directory)).isDirectory(),'Expected ordinary reports directory');
  const lock=join(directory,'media.import.lock');
  let owner;
  try { owner=await open(lock,'wx',0o600); }
  catch (error) {
    if (error.code==='EEXIST') throw Error('A media import already owns the registry. Check reports/media.import.lock');
    throw error;
  }
  try {
    await owner.writeFile(String(process.pid));
    return await convert(root,input,id,alt,flags,directory);
  } finally {
    await owner.close();
    await rm(lock,{force:true});
  }
}

async function convert(root,input,id,alt,flags,directory) {
  assert(/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) && id.length<=90 &&
    !/^(?:con|prn|aux|nul|com\d|lpt\d)$/.test(id),'Invalid image identifier');
  assert(typeof alt==='string' && alt.trim()===alt && alt && alt.length<=500 && !/[\u0000-\u001f\u007f]/.test(alt),'Expected an accessible description');
  assert(flags.every(f=>['--approved','--cutout','--replace'].includes(f)),'Unknown media option');
  const registry=join(root,'src/data/media.json'), eyesFile=join(root,'src/data/ochi.json');
  const folder=join(root,'public/img');
  for(const path of [folder, join(root,'src/data')]) assert((await lstat(path)).isDirectory(),'Expected an ordinary directory');
  assert(await regular(input) && (await lstat(input)).size<=64*1024*1024,'Expected a local image up to 64 MiB');
  // Decode from a stable snapshot. No SVG, remote URLs, animated or multipage inputs.
  const source=await readFile(input);
  const photo=()=>sharp(source,{limitInputPixels:50000000});
  const meta=await photo().metadata();
  assert(['jpeg','png','webp'].includes(meta.format) && (meta.pages??1)===1,'Only still JPEG, PNG and WebP files are supported');
  const {width:w, height:h}=meta.autoOrient;
  assert(w>=320 && h>0 && w<=16383 && h<=16383,'Image must have a width of 320 or more and fit WebP dimensions');
  const cutout=flags.includes('--cutout');
  if(cutout) assert(w===h && meta.hasAlpha,'Cutouts require square images with transparency');
  const controls=[registry,eyesFile];
  for(const path of controls) assert(await regular(path),'Missing registry: '+path);
  const original=await readFile(registry,'utf8');
  const media=JSON.parse(original), previous=Object.hasOwn(media,id) ? media[id] : undefined;
  assert(!previous || flags.includes('--replace'),'Already registered. Review the existing asset before using --replace');
  const widths=[...new Set([320,480,800,1200,1600,w].filter(n=>n<=w))].sort((a,b)=>a-b);
  const info={w,h,widths,alt,concept:!flags.includes('--approved'),...(cutout?{cutout:true}:{})};
  const stage=await mkdtemp(join(directory,'media-'));
  const jobs=new Map(),placed=[],backups=[];
  let retain=false;
  try {
    for(const n of previous?.widths??[]) {
      assert(Number.isInteger(n) && n>0 && n<=16383,'Invalid previous image width');
      jobs.set(join(folder,id+'-'+n+'.webp'),null);
    }
    for(const width of widths) {
      const file=id+'-'+width+'.webp';
      const target=join(folder,file);
      assert(jobs.has(target) || !await regular(target),'Unregistered file already present: '+file);
      const next=join(stage,file);
      // Sharp defaults strip optional EXIF, location and XMP metadata on output.
      await photo().autoOrient().resize({width}).webp({quality:88}).toFile(next);
      const [x,y]=webpDimensions(await readFile(next),file);
      assert(x===width && Math.abs(y-h*width/w)<=1,'Unexpected output dimensions');
      jobs.set(target,next);
    }
    const eyes=JSON.parse(await readFile(eyesFile,'utf8'));
    const overlay=id==='hero'?'hero-desktop':id;
    const resetEyes=Object.hasOwn(eyes,overlay);
    if(resetEyes) {
      delete eyes[overlay];
      const updated=join(stage,'ochi.json');
      await writeFile(updated,JSON.stringify(eyes)+'\n');
      jobs.set(eyesFile,updated);
    }
    media[id]=info;
    const updated=join(stage,'media.json');
    await writeFile(updated,JSON.stringify(media,null,2)+'\n');
    jobs.set(registry,updated);
    assert(await readFile(registry,'utf8')===original,'Registry changed during conversion. Retry with current data');
    for(const [path,next] of jobs) {
      if(await regular(path)) {
        const backup=join(stage,'original-'+backups.length);
        await rename(path,backup);
        backups.push([path,backup]);
      }
      if(next) {
        await rename(next,path);
        placed.push(path);
      }
    }
    return {id,...info,resetEyes};
  } catch(error) {
    try {
      for(const path of placed.reverse()) await rm(path,{force:true});
      for(const [path,saved] of backups.reverse()) await rename(saved,path);
    } catch (recovery) {
      retain=true;
      throw new AggregateError([error,recovery],'Recover originals from '+stage);
    }
    throw error;
  } finally {
    if(!retain) await rm(stage,{recursive:true,force:true});
  }
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [input,id,alt,...options]=process.argv.slice(2);
  assert(input && id && alt,'npm run media -- <local-file> <id> "<alt>" [--replace] [--cutout] [--approved]');
  console.log(await importPhoto(process.cwd(),input,id,alt,options));
}
