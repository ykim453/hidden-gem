import fs from 'node:fs';
const files = ['index.html', 'style.css', 'client.js', 'discover.js', 'discover.css', 'vendor/react.js', 'vendor/react-dom.js', 'images/atelier.jpg', 'images/bookshop.jpg', 'vendor/REACT-LICENSE.txt'];
const assets = Object.fromEntries(files.map(name => ['/' + name, fs.readFileSync('public/' + name).toString('base64')]));
const shops = JSON.parse(fs.readFileSync('worker/shops.json', 'utf8'));
fs.mkdirSync('dist/server', {recursive:true});
fs.writeFileSync('dist/server/index.js', 'const assets = ' + JSON.stringify(assets) + ';\nconst shops = ' + JSON.stringify(shops) + ';\n' + fs.readFileSync('worker/gems.js','utf8') + '\n' + fs.readFileSync('worker/api.js','utf8'));
