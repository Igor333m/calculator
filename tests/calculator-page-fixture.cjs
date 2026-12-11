const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function readCalculatorPage(file) {
  const html = readFileSync(path.join(root, file), 'utf8');
  const placeholder = /<div\b[^>]*\bdata-truck-input="([^"]+)"[^>]*>/g;
  const inputs = new Map();
  const document = {
    querySelectorAll() {
      return Array.from(html.matchAll(placeholder), ([, id]) => ({
        dataset: { truckInput: id },
        insertAdjacentHTML(_position, markup) { inputs.set(id, markup); }
      }));
    }
  };
  vm.runInNewContext(readFileSync(path.join(root, 'js', 'inputs.js'), 'utf8'), { document });
  return html.replace(placeholder, (tag, id) => tag + inputs.get(id));
}

module.exports = { readCalculatorPage };
