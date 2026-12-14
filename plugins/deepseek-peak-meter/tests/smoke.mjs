// Load-time smoke test: exercises the real client.js module, its factory,
// the locale dictionaries and the slot registration with stub Cordis objects.
import { readFileSync } from 'node:fs';

let loaded;
globalThis.window = {
  __ModuleLoader__: {
    load(config) {
      loaded = config;
    },
  },
};

await import('../client.js');
if (loaded === undefined) throw new Error('module loader was never called');
if (loaded.id !== '@xiaoyu/dsh-peak-meter') throw new Error('unexpected plugin id: ' + loaded.id);

const ReactStub = {
  createElement() {
    return { type: 'stub' };
  },
  useState(value) {
    return [value, function () {}];
  },
  useEffect() {},
};
const plugin = loaded.factory(function require(name) {
  if (name === 'react') return ReactStub;
  throw new Error('unexpected require: ' + name);
});

if (typeof plugin.apply !== 'function') throw new Error('plugin has no apply');
const inject = plugin.inject || [];
if (!inject.includes('slots') || !inject.includes('locale')) throw new Error('missing inject: ' + JSON.stringify(inject));

const dicts = {};
let registeredSlot = null;
let effectLabels = [];
const t = function (key, params) {
  const dict = dicts.zh || {};
  const template = dict[key];
  if (template === undefined) return key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, function (m, name) {
    return name in params ? String(params[name]) : m;
  });
};

const ctx = {
  effect(callback, label) {
    effectLabels.push(label);
    const dispose = callback();
    return typeof dispose === 'function' ? dispose : function () {};
  },
  locale: {
    register(ns, entries) {
      if (ns !== 'peakMeter') throw new Error('unexpected namespace: ' + ns);
      if (dicts.zh !== undefined) throw new Error('registered twice');
      dicts.zh = entries.zh;
      dicts.en = entries.en;
      return function () {};
    },
    bind(ns) {
      return t;
    },
  },
  slots: {
    inject(key, callback) {
      if (key !== 'conversation.composer.dock') throw new Error('unexpected slot: ' + key);
      return callback();
    },
    register(options, component) {
      registeredSlot = { options, component };
      return function () {};
    },
  },
};

plugin.apply(ctx);

if (registeredSlot === null) throw new Error('no slot registered');
if (registeredSlot.options.name !== 'conversation.composer.dock') throw new Error('wrong slot name');
if (registeredSlot.options.id !== 'deepseek-peak-meter') throw new Error('wrong slot id');
if (typeof registeredSlot.component !== 'function') throw new Error('slot entry is not a component');
const label = registeredSlot.options.label();
if (typeof label !== 'string' || label.length === 0) throw new Error('slot label is not localized: ' + label);

const zhKeys = Object.keys(dicts.zh).sort();
const enKeys = Object.keys(dicts.en).sort();
const missingEn = zhKeys.filter((k) => !(k in dicts.en));
const missingZh = enKeys.filter((k) => !(k in dicts.zh));
if (missingEn.length || missingZh.length) {
  throw new Error('locale key mismatch: missingEn=' + missingEn + ' missingZh=' + missingZh);
}

const placeholders = (from) => (from.match(/\{\w+\}/g) || []).sort().join(',');
const badPlaceholders = zhKeys.filter((k) => placeholders(dicts.zh[k]) !== placeholders(dicts.en[k]));
if (badPlaceholders.length) throw new Error('placeholder mismatch: ' + badPlaceholders);

// Every render-path key the component asks for must exist in both dictionaries.
const used = [
  'slot.label', 'badge.peak', 'badge.off', 'badge.toPeak', 'badge.toOff', 'badge.expand',
  'badge.collapse', 'card.title', 'card.pricePeak', 'card.priceOff', 'card.untilPeak',
  'card.untilOff', 'card.next', 'caption.peak', 'caption.off', 'timeline.title',
  'timeline.working', 'timeline.weekend', 'timeline.holiday', 'rule', 'prices.title',
  'prices.row', 'prices.snapshot', 'credit', 'link.pricing', 'link.pricingUrl', 'time.day',
  'time.hour', 'time.minute', 'time.second', 'time.tomorrow',
  'weekday.0', 'weekday.1', 'weekday.2', 'weekday.3', 'weekday.4', 'weekday.5', 'weekday.6',
];
const unknown = used.filter((k) => !(k in dicts.zh));
if (unknown.length) throw new Error('render uses unknown keys: ' + unknown);
const sample = t('card.untilPeak', { span: '1 天' });
if (!sample.includes('1 天')) throw new Error('interpolation broken: ' + sample);

// The markup in the file must never ship outside the loader format.
const src = readFileSync(new URL('../client.js', import.meta.url), 'utf8');
if (!src.startsWith('/**')) throw new Error('unexpected file head');
if (/^\s*import\s/m.test(src) || /^\s*export\s/m.test(src)) throw new Error('client.js must not use ESM import/export');

console.log('ok   module loaded: ' + loaded.id);
console.log('ok   factory returned apply() with inject ' + JSON.stringify(inject));
console.log('ok   locale registered: ' + zhKeys.length + ' zh keys, ' + enKeys.length + ' en keys, placeholders aligned');
console.log('ok   slot registered: ' + registeredSlot.options.id + ' @ ' + registeredSlot.options.name + ' (order ' + registeredSlot.options.order + ')');
console.log('ok   slot label localized: ' + label);
console.log('ALL PASS');
