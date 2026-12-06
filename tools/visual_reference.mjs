import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

/** Explicit reference capture, never silently accept a changed screenshot. */
export async function reference(name, buffer, metadata, directory, capture = false) {
  if (!directory) return {status:'not-configured'};
  const root = resolve(directory);
  const path = resolve(root, name + '.png');
  const meta = resolve(root, name + '.json');
  if (capture) {
    await mkdir(root, {recursive:true});
    await writeFile(path,buffer,{flag:'wx'});
    await writeFile(meta,JSON.stringify(metadata,null,2),{flag:'wx'});
    return {status:'captured-pending-human-review'};
  }
  if (JSON.stringify(JSON.parse(await readFile(meta,'utf8'))) !== JSON.stringify(metadata)) throw new Error(`${name}: reference environment mismatch`);
  const expected = PNG.sync.read(await readFile(path)), actual = PNG.sync.read(buffer);
  if (expected.width !== actual.width || expected.height !== actual.height) throw new Error(`${name}: reference dimensions changed`);
  const diff = new PNG({width:actual.width,height:actual.height});
  const changed = pixelmatch(expected.data,actual.data,diff.data,actual.width,actual.height,{threshold:0.1});
  if (changed > actual.width*actual.height*0.001) {
    await mkdir('artifacts/visual/diffs',{recursive:true});
    await writeFile(resolve('artifacts/visual/diffs',name+'.png'),PNG.sync.write(diff));
    throw new Error(`${name}: ${changed} changed pixels exceeds 0.1% budget`);
  }
  return {status:'matched',changed};
}
