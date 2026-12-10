const fs = require('node:fs');
try {
  const fd = fs.openSync(process.argv[2], 'r');
  const prefix = Buffer.alloc(16);
  fs.readSync(fd, prefix, 0, 16, 0);
  const header = Buffer.alloc(prefix.readUInt32LE(12));
  fs.readSync(fd,header,0,header.length,16);
  const pkg = JSON.parse(header).files['package.json'];
  const data = Buffer.alloc(pkg.size);
  fs.readSync(fd,data,0,data.length,8+prefix.readUInt32LE(4)+Number(pkg.offset));
  console.log(JSON.parse(data).version);
} catch {}
