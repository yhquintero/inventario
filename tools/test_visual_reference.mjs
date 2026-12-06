import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { reference } from './visual_reference.mjs';
const dir = await mkdtemp(join(tmpdir(),'ng-reference-'));
try {
  const png = new PNG({width:20,height:20}); png.data.fill(255);
  const buffer = PNG.sync.write(png), metadata={browser:'test',platform:'test',fixture:1};
  await reference('fixture',buffer,metadata,dir,true);
  assert.equal((await reference('fixture',buffer,metadata,dir)).changed,0);
  await assert.rejects(reference('fixture',buffer,{...metadata,browser:'other'},dir));
  await assert.rejects(reference('fixture',buffer,metadata,dir,true));
  png.data.fill(0);
  await assert.rejects(reference('fixture',PNG.sync.write(png),metadata,dir));
} finally { await rm(dir,{recursive:true,force:true}); }
console.log('OK — reference capture, exact match, environment mismatch, no overwrite, pixel regression');
