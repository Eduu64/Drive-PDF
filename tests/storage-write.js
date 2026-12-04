const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
(async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'drive-writes-'));
  process.env.LIB_DIR = path.join(dir,'library');
  process.env.ANN_DIR = path.join(dir,'annotations');
  process.env.NASPDF_TOKEN = 'fixture-drive-token';
  const {server} = require('../server.js');
  const request = (url, options = {}) => fetch('http://127.0.0.1:' + server.address().port + url, {
    ...options, headers: {'X-NASPDF-Token':process.env.NASPDF_TOKEN, ...options.headers},
  });
  const upload = (name, body) => request('/api/files?path=' + encodeURIComponent(name), {method:'POST',headers:{'Content-Type':'application/pdf'},body});
  const move = (from,to) => request('/api/move',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({from,to})});
  try {
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    assert.equal((await request('/api/files?path=reject.pdf',{method:'POST',headers:{'X-NASPDF-Token':'wrong'},body:'sample'})).status,401);
    await assert.rejects(fs.access(path.join(process.env.LIB_DIR,'reject.pdf')));
    assert.equal((await upload('invalid.pdf','texto sin formato')).status,415);
    assert.equal((await upload('short.pdf','%PDF')).status,415);
    assert.equal((await upload('a.pdf','%PDF-1.4\nsample')).status,200);
    assert.equal((await upload('a.pdf','other')).status,409);
    assert.equal(await fs.readFile(path.join(process.env.LIB_DIR,'a.pdf'),'utf8'),'%PDF-1.4\nsample');
    await fs.writeFile(path.join(process.env.ANN_DIR,'a.pdf.json'),'{"highlights":[]}');
    assert.equal((await upload('existing.pdf','%PDF-1.4\nkeep')).status,200);
    assert.equal((await move('a.pdf','existing.pdf')).status,409);
    assert.equal((await move('a.pdf','nested/b.pdf')).status,200);
    assert.equal(await fs.readFile(path.join(process.env.LIB_DIR,'nested/b.pdf'),'utf8'),'%PDF-1.4\nsample');
    assert.equal(await fs.readFile(path.join(process.env.ANN_DIR,'nested/b.pdf.json'),'utf8'),'{"highlights":[]}');
    await assert.rejects(fs.access(path.join(process.env.LIB_DIR,'a.pdf')));
    await assert.rejects(fs.access(path.join(process.env.ANN_DIR,'a.pdf.json')));
    const folder = (method, name) => request((method === 'DELETE' ? '/api/folders/' : '/api/folders?path=') + encodeURIComponent(name), {method});
    assert.equal((await folder('POST','empty')).status,200);
    assert.equal((await folder('DELETE','empty')).status,200);
    assert.equal((await folder('DELETE','nested')).status,400);
    const annotation = await request('/api/annotations/nested%2Fb.pdf');
    assert.equal(annotation.status,200);
    assert.deepEqual((await annotation.json()).highlights,[]);
    if (process.platform === 'linux') {
      await fs.symlink(dir,path.join(process.env.LIB_DIR,'outside'));
      assert.notEqual((await folder('POST','outside/new')).status,200);
      await assert.rejects(fs.access(path.join(dir,'new')));
      await fs.writeFile(path.join(dir,'outside.json'),'{"highlights":[1]}');
      await fs.symlink(path.join(dir,'outside.json'),path.join(process.env.ANN_DIR,'outside.pdf.json'));
      assert.deepEqual((await (await request('/api/annotations/outside.pdf')).json()).highlights,[]);
      assert.notEqual((await upload('outside/new.pdf','%PDF-1.4\nsample')).status,200);
      await assert.rejects(fs.access(path.join(dir,'new.pdf')));
      assert.notEqual((await move('nested/b.pdf','outside/new.pdf')).status,200);
      assert.equal(await fs.readFile(path.join(process.env.LIB_DIR,'nested/b.pdf'),'utf8'),'%PDF-1.4\nsample');
    }
    console.log('Subida, colisiones, traslado de anotaciones y confinamiento: OK');
  } finally {
    server.close();
    await fs.rm(dir,{recursive:true,force:true});
    process.exitCode = 0;
  }
})().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});
