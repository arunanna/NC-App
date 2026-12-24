const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createRequire} = require('node:module');

// Runs the real provider callbacks without native modules or Firebase traffic.
// State/effect slots preserve their identity across explicit test rerenders.
function mountProvider(root, modules) {
  const requireApp = createRequire(path.join(root, 'package.json'));
  const babel = requireApp('@babel/core');
  const slots = []; let cursor = 0; let effects = []; let value;
  const same = (a, b) => a && b && a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  const react = {
    createElement: (_type, props) => props,
    createContext: () => ({Provider: 'Provider'}),
    useState(initial) {
      const i = cursor++;
      if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial;
      return [slots[i], next => {slots[i] = typeof next === 'function' ? next(slots[i]) : next;}];
    },
    useRef(initial) {const i = cursor++; return slots[i] ||= {current: initial};},
    useMemo(make, deps) {
      const i = cursor++;
      if (!slots[i] || !same(slots[i].deps, deps)) slots[i] = {deps, value: make()};
      return slots[i].value;
    },
    useCallback(fn, deps) {return react.useMemo(() => fn, deps);},
    useEffect(fn, deps) {
      const i = cursor++;
      if (!slots[i] || !same(slots[i].deps, deps)) {
        const old = slots[i]; slots[i] = {deps};
        effects.push(() => {old?.cleanup?.(); slots[i].cleanup = fn();});
      }
    },
  };
  const filename = path.join(root, 'src/state/AppContext.jsx');
  const code = babel.transformSync(fs.readFileSync(filename, 'utf8'), {
    filename, configFile: false, babelrc: false,
    plugins: [requireApp.resolve('@babel/plugin-transform-react-jsx'), requireApp.resolve('@babel/plugin-transform-modules-commonjs')],
  }).code;
  const module = {exports: {}};
  vm.runInNewContext(code, {module, exports: module.exports, require(name) {
    if (name === 'react') return react;
    if (Object.hasOwn(modules, name)) return modules[name];
    throw new Error(`Unexpected provider dependency: ${name}`);
  }, process: {env: {EXPO_PUBLIC_NC_MOBILE_ENV: 'development'}}, console, Date, Map, Set, Object, JSON, AbortController});
  function render() {
    cursor = 0; effects = [];
    value = module.exports.AppProvider({children: null}).value;
    const pending = effects; effects = []; pending.forEach(effect => effect());
    return value;
  }
  render();
  return {render, get value() {return value;}, unmount() {slots.forEach(slot => slot?.cleanup?.());}};
}

module.exports = {mountProvider};
