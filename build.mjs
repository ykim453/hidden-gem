import fs from 'node:fs';
import path from 'node:path';

function publicAssets(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return publicAssets(file);
    if (!entry.isFile() || entry.name.startsWith('.')) return [];
    const url = '/' + path.relative('public', file).split(path.sep).join('/');
    return [[url, fs.readFileSync(file).toString('base64')]];
  });
}

const assets = Object.fromEntries(publicAssets('public'));
const shops = JSON.parse(fs.readFileSync('worker/shops.json', 'utf8'));
const features = ['accounts', 'shops', 'discoveries', 'shop-claims', 'accessibility', 'partnerships', 'coupon-loop', 'coupons'];
const workerFiles = ['worker/shared/http.js', ...features.map(name => 'worker/features/' + name + '.js'), 'worker/router.js'];
const worker = [
  'const assets = ' + JSON.stringify(assets) + ';',
  'const shops = ' + JSON.stringify(shops) + ';',
  ...workerFiles.map(file => fs.readFileSync(file, 'utf8'))
].join('\n\n');
fs.mkdirSync('dist/server', { recursive: true });
fs.writeFileSync('dist/server/index.js', worker);
