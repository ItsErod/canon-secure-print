// Minimal stand-in for the JXA ObjC bridge used by the presets script in
// install-mac.sh. Prefs persist as type-tagged JSON so tests can check that
// integers stay integers and other entries are kept as they were.
'use strict';
const fs = require('fs');
const path = require('path');

const NIL = { isNil: () => true };
class NSStr { constructor(s) { this.s = String(s); } isNil() { return false; } get js() { return this.s; } }
class NSNum { constructor(v, kind) { this.v = v; this.kind = kind; } isNil() { return false; } get js() { return this.v; } }
class NSArr {
  constructor(a) { this.a = a || []; }
  isNil() { return false; }
  get count() { return this.a.length; }
  objectAtIndex(i) { return this.a[i]; }
  addObject(o) { this.a.push(o); }
  get mutableCopy() { return new NSArr(this.a.slice()); }
}
class NSDict {
  constructor(m) { this.m = m || new Map(); }
  isNil() { return false; }
  objectForKey(k) { return this.m.has(k) ? this.m.get(k) : NIL; }
  setObjectForKey(v, k) { this.m.set(String(k), v); }
  get mutableCopy() { return new NSDict(new Map(this.m)); }
  get count() { return this.m.size; }
}

function toTagged(o) {
  if (o instanceof NSStr) return { t: 'str', v: o.s };
  if (o instanceof NSNum) return { t: o.kind, v: o.v };
  if (o instanceof NSArr) return { t: 'arr', v: o.a.map(toTagged) };
  if (o instanceof NSDict) { const v = {}; for (const [k, x] of o.m) v[k] = toTagged(x); return { t: 'dict', v }; }
  throw new Error('fake-objc: cannot store ' + typeof o + ' ' + JSON.stringify(o));
}
function fromTagged(x) {
  switch (x.t) {
    case 'str': return new NSStr(x.v);
    case 'int': case 'real': case 'bool': return new NSNum(x.v, x.t);
    case 'arr': return new NSArr(x.v.map(fromTagged));
    case 'dict': { const m = new Map(); for (const k of Object.keys(x.v)) m.set(k, fromTagged(x.v[k])); return new NSDict(m); }
    default: throw new Error('fake-objc: bad tag ' + x.t);
  }
}

const dir = process.env.REMAX_FAKE_PREFS_DIR || '/tmp';
const file = (domain) => path.join(dir, domain + '.json');

function $(x) {
  if (typeof x === 'string') return new NSStr(x);
  throw new Error('fake-objc: $() only wraps strings here');
}
$.NSMutableDictionary = { get dictionary() { return new NSDict(); } };
$.NSMutableArray = { get array() { return new NSArr(); } };
$.NSNumber = { numberWithInt: (v) => new NSNum(v, 'int') };
$.NSUserDefaults = {
  standardUserDefaults: {
    persistentDomainForName(domain) {
      const f = file(domain);
      if (!fs.existsSync(f)) return NIL;
      return fromTagged(JSON.parse(fs.readFileSync(f, 'utf8')));
    },
    setPersistentDomainForName(d, domain) {
      if (!(d instanceof NSDict)) throw new Error('fake-objc: domain must be a dictionary');
      fs.writeFileSync(file(domain), JSON.stringify(toTagged(d), null, 1));
    },
    get synchronize() { return true; },
  },
};
const ObjC = { import() {} };
module.exports = { $, ObjC };
