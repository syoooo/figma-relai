// An in-memory stand-in for the `figma` global, covering the part of the Plugin API
// the plugin and the smoke drivers use. It is written from what the plugin expects and
// from what earlier runs against Figma returned; where Figma is known to behave
// differently from what one would assume, the fake follows Figma and says so in a
// comment. Anything it does not model is listed in README.md ("What the fake host
// cannot tell you").
//
// One Machine holds what a computer shares between files (clientStorage); one
// FakeFile is one open document. createFigma(file, ...) builds the global a plugin
// instance sees; opening the plugin again builds a new one over the same file.

const MIXED = Symbol('figma.mixed');
const GREY = { r: 217 / 255, g: 217 / 255, b: 217 / 255 };
const clone = (v) => (v === undefined ? undefined : structuredClone(v));

export class Machine {
  constructor() {
    this.storage = new Map();
  }
}

export class FakeFile {
  constructor(name, { pages = ['Page 1'], fileKey } = {}) {
    this.name = name;
    this.fileKey = fileKey;
    this.nextId = 2;
    this.nodes = new Map();
    this.variables = new Map();
    this.collections = new Map();
    this.removedVariables = new Map();
    this.styles = new Map();
    this.listeners = new Set(); // plugin instances' event sinks
    this.loadedFonts = new Set();
    this.missingFonts = new Set();
    this.root = makeNode(this, 'DOCUMENT', { id: '0:0', name });
    for (const [i, p] of pages.entries()) {
      const page = makeNode(this, 'PAGE', { id: `0:${i + 1}`, name: p });
      this.root._append(page);
    }
    this.currentPage = this.root.children[0];
    this.currentPage._loaded = true;
  }
  id() {
    return `${Math.floor(this.nextId / 1000) + 1}:${this.nextId++}`;
  }
  emit(type, payload) {
    // Figma delivers document changes some time after the change, not during the
    // call that made it (no upper bound); the plugin's own writes therefore come
    // back to it as changes it did not make. 30 ms stands in for that delay.
    if (type === 'documentchange') {
      this.pending ??= [];
      this.pending.push(payload);
      if (this.pending.length === 1) {
        setTimeout(() => {
          const batch = this.pending.splice(0);
          for (const l of this.listeners) l('documentchanges', batch);
        }, 30);
      }
      return;
    }
    for (const l of this.listeners) l(type, payload);
  }
}

// ── nodes ──────────────────────────────────────────────────────────────

const SHAPES = new Set(['RECTANGLE', 'ELLIPSE', 'POLYGON', 'STAR', 'VECTOR', 'LINE']);
const CONTAINERS = new Set(['DOCUMENT', 'PAGE', 'FRAME', 'GROUP', 'COMPONENT', 'COMPONENT_SET', 'INSTANCE', 'SECTION', 'BOOLEAN_OPERATION']);

function makeNode(file, type, init = {}) {
  const node = {};
  const data = new Map();
  const shared = new Map();
  let name = init.name ?? defaultName(type);
  let removed = false;
  Object.defineProperties(node, {
    id: { value: init.id ?? file.id(), enumerable: true },
    type: { value: type, enumerable: true },
    name: { get: () => name, set: (v) => void ((name = String(v)), touch(file, node, 'name')), enumerable: true },
    removed: { get: () => removed, enumerable: true },
    parent: { value: null, writable: true, enumerable: false },
    _file: { value: file },
    _setRemoved: { value: () => (removed = true) },
  });
  Object.assign(node, {
    getPluginData: (k) => data.get(k) ?? '',
    setPluginData: (k, v) => {
      if (v === '') data.delete(k);
      else data.set(k, String(v));
    },
    getPluginDataKeys: () => [...data.keys()],
    getSharedPluginData: (ns, k) => shared.get(ns)?.get(k) ?? '',
    setSharedPluginData: (ns, k, v) => {
      if (!shared.has(ns)) shared.set(ns, new Map());
      if (v === '') shared.get(ns).delete(k);
      else shared.get(ns).set(k, String(v));
    },
    getSharedPluginDataKeys: (ns) => [...(shared.get(ns)?.keys() ?? [])],
    setRelaunchData: () => {},
    getRelaunchData: () => ({}),
    toString: () => `[Node ${node.id}]`,
  });
  if (type !== 'DOCUMENT') {
    node.remove = () => {
      if (type === 'PAGE' && file.currentPage === node) throw new Error('Removing the current page is not supported');
      detach(node);
      const drop = (n) => {
        n._setRemoved();
        file.nodes.delete(n.id);
        for (const c of n.children ?? []) drop(c);
      };
      drop(node);
      file.emit('documentchange', { type: 'DELETE', id: node.id });
    };
  }
  if (CONTAINERS.has(type)) addChildren(node);
  if (type !== 'DOCUMENT') addModes(file, node);
  if (type === 'PAGE') addPage(file, node);
  if (type !== 'DOCUMENT' && type !== 'PAGE') addScene(file, node, type, init);
  if (type === 'TEXT') addText(file, node);
  if (type === 'COMPONENT') {
    node.key = `fake-${node.id.replace(':', '-')}`;
    node.description = '';
    node.createInstance = () => {
      const inst = makeNode(file, 'INSTANCE', { name: node.name, width: node.width, height: node.height });
      inst.mainComponent = node;
      inst.getMainComponentAsync = async () => node;
      file.currentPage._append(inst);
      return inst;
    };
  }
  file.nodes.set(node.id, node);
  return node;
}

function defaultName(type) {
  return { RECTANGLE: 'Rectangle', ELLIPSE: 'Ellipse', POLYGON: 'Polygon', STAR: 'Star', FRAME: 'Frame', TEXT: 'Text', PAGE: 'Page', LINE: 'Line', COMPONENT: 'Component', SECTION: 'Section', GROUP: 'Group' }[type] ?? type.toLowerCase();
}

function touch(file, node, property) {
  if (node.type === 'DOCUMENT' || node.removed) return;
  file.emit('documentchange', { type: 'PROPERTY_CHANGE', id: node.id, property });
}

function detach(node) {
  const p = node.parent;
  if (!p) return;
  const i = p._kids.indexOf(node);
  if (i >= 0) p._kids.splice(i, 1);
  node.parent = null;
}

function addChildren(node) {
  const kids = [];
  Object.defineProperty(node, '_kids', { value: kids });
  Object.defineProperty(node, 'children', { get: () => kids.slice(), enumerable: true });
  const insert = (i, child) => {
    if (child.type === 'PAGE' && node.type !== 'DOCUMENT') throw new Error('Cannot move a page into a node');
    detach(child);
    kids.splice(Math.min(i, kids.length), 0, child);
    child.parent = node;
    return child;
  };
  node._append = (c) => insert(kids.length, c);
  node.appendChild = (c) => void insert(kids.length, c);
  node.insertChild = (i, c) => void insert(i, c);
  const walk = (cb, out, first) => {
    for (const k of kids) {
      if (cb(k)) {
        out.push(k);
        if (first) return true;
      }
      if (k.children && k._walk(cb, out, first)) return true;
    }
    return false;
  };
  node._walk = walk;
  node.findAll = (cb = () => true) => {
    const out = [];
    walk(cb, out, false);
    return out;
  };
  node.findOne = (cb) => {
    const out = [];
    walk(cb, out, true);
    return out[0] ?? null;
  };
  node.findChildren = (cb = () => true) => kids.filter(cb);
  node.findChild = (cb) => kids.find(cb) ?? null;
  node.findAllWithCriteria = ({ types } = {}) => node.findAll((n) => !types || types.includes(n.type));
}

// Explicit variable modes, on pages and scene nodes. Under dynamic-page access
// Figma takes the collection object; the deprecated id form throws.
function addModes(file, node) {
  let modes = {};
  const collectionOf = (c, fn) => {
    if (typeof c === 'string') throw new Error(`${fn}: pass the collection, not its id (dynamic-page)`);
    return c.id;
  };
  Object.defineProperty(node, 'explicitVariableModes', { get: () => ({ ...modes }), enumerable: true });
  node.setExplicitVariableModeForCollection = (collection, modeId) => {
    modes = { ...modes, [collectionOf(collection, 'setExplicitVariableModeForCollection')]: modeId };
    touch(file, node, 'explicitVariableModes');
  };
  node.clearExplicitVariableModeForCollection = (collection) => {
    const { [collectionOf(collection, 'clearExplicitVariableModeForCollection')]: _gone, ...rest } = modes;
    modes = rest;
    touch(file, node, 'explicitVariableModes');
  };
}

function addPage(file, page) {
  page._loaded = false;
  let selection = [];
  Object.defineProperty(page, 'selection', {
    get: () => selection.filter((n) => !n.removed),
    set: (v) => {
      selection = [...v];
      if (file.currentPage === page) file.emit('selectionchange');
    },
    enumerable: true,
  });
  page.loadAsync = async () => {
    page._loaded = true;
  };
  page.backgrounds = [{ type: 'SOLID', color: { r: 0.96, g: 0.96, b: 0.96 }, visible: true, opacity: 1, blendMode: 'NORMAL' }];
  page.flowStartingPoints = [];
  page.on = (type, cb) => file.emit('page-listen', { page, type, cb });
  page.off = () => {};
}

function solid(color, extra = {}) {
  return { type: 'SOLID', visible: true, opacity: 1, blendMode: 'NORMAL', color: { ...color }, boundVariables: {}, ...extra };
}

function addScene(file, node, type, init) {
  let width = init.width ?? 100;
  let height = init.height ?? 100;
  const props = {
    x: 0,
    y: 0,
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'PASS_THROUGH',
    rotation: 0,
    isMask: false,
    effects: [],
    effectStyleId: '',
    exportSettings: [],
    constraints: { horizontal: 'MIN', vertical: 'MIN' },
    layoutAlign: 'INHERIT',
    layoutGrow: 0,
    layoutPositioning: 'AUTO',
    boundVariables: {},
  };
  if (type !== 'GROUP' && type !== 'SECTION') {
    Object.assign(props, {
      fills: SHAPES.has(type) && type !== 'LINE' && type !== 'VECTOR' ? [solid(GREY)] : type === 'FRAME' || type === 'COMPONENT' ? [solid({ r: 1, g: 1, b: 1 })] : type === 'TEXT' ? [solid({ r: 0, g: 0, b: 0 })] : [],
      strokes: type === 'LINE' ? [solid({ r: 0, g: 0, b: 0 })] : [],
      strokeWeight: 1,
      strokeAlign: type === 'TEXT' || type === 'LINE' ? 'CENTER' : 'INSIDE',
      fillStyleId: '',
      strokeStyleId: '',
    });
  }
  if (type === 'RECTANGLE' || type === 'FRAME' || type === 'COMPONENT' || type === 'INSTANCE') {
    Object.assign(props, { cornerRadius: 0, topLeftRadius: 0, topRightRadius: 0, bottomLeftRadius: 0, bottomRightRadius: 0 });
  }
  if (type === 'POLYGON') props.pointCount = 3;
  if (type === 'STAR') Object.assign(props, { pointCount: 5, innerRadius: 0.38 });
  if (type === 'FRAME' || type === 'COMPONENT' || type === 'INSTANCE' || type === 'COMPONENT_SET') {
    Object.assign(props, {
      layoutMode: 'NONE',
      layoutWrap: 'NO_WRAP',
      primaryAxisSizingMode: 'AUTO',
      counterAxisSizingMode: 'FIXED',
      primaryAxisAlignItems: 'MIN',
      counterAxisAlignItems: 'MIN',
      paddingLeft: 0,
      paddingRight: 0,
      paddingTop: 0,
      paddingBottom: 0,
      itemSpacing: 0,
      counterAxisSpacing: 0,
      clipsContent: true,
      layoutGrids: [],
      gridStyleId: '',
    });
  }
  for (const [k, v] of Object.entries(props)) {
    let val = Array.isArray(v) ? Object.freeze(clone(v)) : v;
    Object.defineProperty(node, k, {
      // Figma lists a paint's variable binding on the node too: boundVariables.fills and
      // .strokes hold one alias per bound paint
      get: k === 'boundVariables' ? () => withPaintBindings(node, val) : () => val,
      set: (nv) => {
        if (k === 'layoutWrap' && nv === 'WRAP' && node.layoutMode !== 'HORIZONTAL') throw new Error('layoutWrap WRAP needs layoutMode HORIZONTAL');
        val = Array.isArray(nv) ? Object.freeze(clone(nv)) : nv;
        touch(file, node, k);
      },
      enumerable: true,
    });
  }
  let sizingH = 'FIXED';
  let sizingV = 'FIXED';
  Object.defineProperties(node, {
    width: { get: () => width, enumerable: true },
    height: { get: () => height, enumerable: true },
    layoutSizingHorizontal: {
      get: () => sizingH,
      set: (v) => {
        if (v === 'FILL' && !(node.parent && node.parent.layoutMode && node.parent.layoutMode !== 'NONE')) throw new Error('FILL can only be set on children of auto-layout frames');
        if (v === 'HUG' && !(node.layoutMode && node.layoutMode !== 'NONE') && type !== 'TEXT') throw new Error('HUG can only be set on auto-layout frames and text nodes');
        sizingH = v;
      },
      enumerable: true,
    },
    layoutSizingVertical: {
      get: () => sizingV,
      set: (v) => {
        if (v === 'FILL' && !(node.parent && node.parent.layoutMode && node.parent.layoutMode !== 'NONE')) throw new Error('FILL can only be set on children of auto-layout frames');
        sizingV = v;
      },
      enumerable: true,
    },
    absoluteTransform: { get: () => [[1, 0, absX(node)], [0, 1, absY(node)]], enumerable: true },
    relativeTransform: { get: () => [[1, 0, node.x], [0, 1, node.y]], enumerable: true },
    absoluteBoundingBox: { get: () => ({ x: absX(node), y: absY(node), width, height }), enumerable: true },
    absoluteRenderBounds: { get: () => ({ x: absX(node), y: absY(node), width, height }), enumerable: true },
  });
  node.resize = (w, h) => {
    if (!(w >= 0.01) || !(h >= 0.01)) throw new Error('Expected width and height to be at least 0.01');
    width = w;
    height = h;
    touch(file, node, 'width');
  };
  node.resizeWithoutConstraints = node.resize;
  node.rescale = (s) => node.resize(width * s, height * s);
  node.setBoundVariable = (field, variable) => {
    const bv = { ...node.boundVariables };
    if (variable) bv[field] = { type: 'VARIABLE_ALIAS', id: variable.id };
    else delete bv[field];
    node.boundVariables = bv;
  };
  node.clone = () => {
    const c = makeNode(file, type, { name: node.name, width, height });
    for (const k of Object.keys(props)) {
      try {
        c[k] = node[k];
      } catch {}
    }
    if (type === 'TEXT') c._setText(node.characters);
    for (const [id, m] of Object.entries(node.explicitVariableModes)) c.setExplicitVariableModeForCollection({ id }, m);
    for (const kid of node.children ?? []) c._append(kid.clone());
    (node.parent ?? file.currentPage)._append(c);
    return c;
  };
  node.exportAsync = async () => new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  node.getCSSAsync = async () => ({});
  node.getStyledTextSegments = () => [];
  if (type === 'INSTANCE') {
    node.componentProperties = {};
    node.setProperties = () => {};
    node.detachInstance = () => node;
  }
}

function withPaintBindings(node, own) {
  const { fills: _f, strokes: _s, ...out } = own;
  for (const key of ['fills', 'strokes']) {
    const paints = node[key];
    const aliases = Array.isArray(paints) ? paints.map((p) => p?.boundVariables?.color).filter(Boolean) : [];
    if (aliases.length) out[key] = aliases;
  }
  return out;
}

function absX(n) {
  let x = 0;
  for (let p = n; p && p.type !== 'PAGE' && p.type !== 'DOCUMENT'; p = p.parent) x += p.x ?? 0;
  return x;
}
function absY(n) {
  let y = 0;
  for (let p = n; p && p.type !== 'PAGE' && p.type !== 'DOCUMENT'; p = p.parent) y += p.y ?? 0;
  return y;
}

function addText(file, node) {
  let characters = '';
  let fontName = { family: 'Inter', style: 'Regular' };
  const needFont = () => {
    const key = `${fontName.family}|${fontName.style}`;
    // Figma refuses a text write until the node's font is loaded
    if (!file.loadedFonts.has(key)) throw new Error(`in set_characters: Cannot write to node with unloaded font "${fontName.family} ${fontName.style}". Please call figma.loadFontAsync({ family: "${fontName.family}", style: "${fontName.style}" }) and await the returned promise first.`);
  };
  node._setText = (v) => (characters = String(v));
  Object.defineProperties(node, {
    characters: {
      get: () => characters,
      set: (v) => {
        needFont();
        characters = String(v);
        touch(file, node, 'characters');
      },
      enumerable: true,
    },
    fontName: {
      get: () => fontName,
      set: (v) => {
        fontName = { ...v };
        touch(file, node, 'fontName');
      },
      enumerable: true,
    },
    hasMissingFont: { get: () => file.missingFonts.has(`${fontName.family}|${fontName.style}`), enumerable: true },
  });
  Object.assign(node, {
    fontSize: 12,
    textAutoResize: 'WIDTH_AND_HEIGHT',
    textAlignHorizontal: 'LEFT',
    textAlignVertical: 'TOP',
    letterSpacing: { unit: 'PERCENT', value: 0 },
    lineHeight: { unit: 'AUTO' },
    textCase: 'ORIGINAL',
    textDecoration: 'NONE',
    paragraphSpacing: 0,
    textStyleId: '',
    autoRename: true,
  });
  node.getRangeFontName = () => fontName;
  node.setRangeFontName = (_s, _e, f) => (fontName = { ...f });
  node.getRangeFontSize = () => node.fontSize;
  node.setRangeFontSize = (_s, _e, v) => (node.fontSize = v);
  node.getRangeFills = () => node.fills;
  node.setRangeFills = (_s, _e, v) => (node.fills = v);
  node.insertCharacters = (i, t) => {
    needFont();
    characters = characters.slice(0, i) + t + characters.slice(i);
  };
  node.deleteCharacters = (s, e) => {
    needFont();
    characters = characters.slice(0, s) + characters.slice(e);
  };
}

// ── variables ──────────────────────────────────────────────────────────

function makeCollection(file, name) {
  const id = `VariableCollectionId:${file.id()}`;
  const modeId = `${file.id()}`;
  const c = {
    id,
    name,
    key: `fake-${id}`,
    remote: false,
    hiddenFromPublishing: false,
    modes: [{ modeId, name: 'Mode 1' }],
    defaultModeId: modeId,
    variableIds: [],
    remove() {
      for (const vid of [...c.variableIds]) file.variables.get(vid)?.remove();
      file.collections.delete(id);
    },
    addMode(n) {
      const m = file.id();
      c.modes.push({ modeId: m, name: n });
      return m;
    },
    renameMode(m, n) {
      const mode = c.modes.find((x) => x.modeId === m);
      if (mode) mode.name = n;
    },
    removeMode(m) {
      c.modes = c.modes.filter((x) => x.modeId !== m);
    },
  };
  file.collections.set(id, c);
  return c;
}

function makeVariable(file, name, collection, resolvedType) {
  const id = `VariableID:${file.id()}`;
  const v = {
    id,
    name,
    key: `fake-${id}`,
    resolvedType,
    variableCollectionId: collection.id,
    valuesByMode: {},
    scopes: ['ALL_SCOPES'],
    codeSyntax: {},
    description: '',
    remote: false,
    hiddenFromPublishing: false,
    setValueForMode(mode, value) {
      v.valuesByMode = { ...v.valuesByMode, [mode]: clone(value) };
    },
    setVariableCodeSyntax(platform, value) {
      v.codeSyntax = { ...v.codeSyntax, [platform]: value };
    },
    removeVariableCodeSyntax(platform) {
      const { [platform]: _drop, ...rest } = v.codeSyntax;
      v.codeSyntax = rest;
    },
    resolveForConsumer() {
      return { value: Object.values(v.valuesByMode)[0], resolvedType };
    },
    remove() {
      collection.variableIds = collection.variableIds.filter((x) => x !== id);
      file.variables.delete(id);
      // Figma keeps answering getVariableByIdAsync for a deleted variable, with its
      // name and values; only the file's local lists leave it out.
      file.removedVariables.set(id, v);
    },
  };
  for (const m of collection.modes) v.valuesByMode[m.modeId] = resolvedType === 'COLOR' ? { r: 0, g: 0, b: 0, a: 1 } : resolvedType === 'FLOAT' ? 0 : resolvedType === 'BOOLEAN' ? false : '';
  collection.variableIds.push(id);
  file.variables.set(id, v);
  return v;
}

// ── styles ─────────────────────────────────────────────────────────────

// A style is a host object like a node, with plugin data, but it has no parent
function makePaintStyle(file) {
  const data = new Map();
  const id = `S:fake-${file.id()},`;
  const s = {
    id,
    type: 'PAINT',
    name: '',
    key: `fake-${id}`,
    description: '',
    remote: false,
    paints: [],
    boundVariables: {},
    getPluginData: (k) => data.get(k) ?? '',
    setPluginData: (k, v) => (v === '' ? data.delete(k) : data.set(k, String(v))),
    getPluginDataKeys: () => [...data.keys()],
    remove: () => file.styles.delete(id),
  };
  file.styles.set(id, s);
  return s;
}

// ── the global ─────────────────────────────────────────────────────────

/**
 * Build the `figma` global one plugin instance sees.
 * hooks.post(msg)  figma.ui.postMessage
 * hooks.notify(text, opts)
 * hooks.resize(w, h), hooks.close()
 */
export function createFigma(file, machine, hooks) {
  const uiHandlers = new Set();
  const events = new Map();
  const on = (type, cb) => {
    if (!events.has(type)) events.set(type, new Set());
    events.get(type).add(cb);
  };
  const off = (type, cb) => events.get(type)?.delete(cb);
  const fire = (type, payload) => {
    for (const cb of events.get(type) ?? []) {
      try {
        cb(payload);
      } catch {}
    }
  };
  const pageListeners = [];
  const sink = (type, payload) => {
    if (type === 'page-listen') {
      pageListeners.push(payload);
      return;
    }
    if (type === 'documentchanges') {
      for (const l of pageListeners) if (l.type === 'nodechange') l.cb({ nodeChanges: payload });
      fire('documentchange', { documentChanges: payload });
      return;
    }
    fire(type, payload);
  };
  file.listeners.add(sink);

  const created = (node) => {
    file.currentPage._append(node);
    file.emit('documentchange', { type: 'CREATE', id: node.id });
    return node;
  };

  const ui = {
    postMessage: (msg) => hooks.post(clone(msg)),
    on: (type, cb) => type === 'message' && uiHandlers.add(cb),
    off: (type, cb) => type === 'message' && uiHandlers.delete(cb),
    once: (type, cb) => {
      const w = (m) => {
        uiHandlers.delete(w);
        cb(m);
      };
      uiHandlers.add(w);
    },
    resize: (w, h) => hooks.resize?.(w, h),
    reposition: () => {},
    show: () => {},
    hide: () => {},
    close: () => hooks.close?.(),
  };
  // onmessage stays a plain own property, absent until something assigns it
  const deliver = (msg) => {
    for (const cb of [...uiHandlers]) cb(msg, { origin: 'null' });
    if (typeof ui.onmessage === 'function') ui.onmessage(msg, { origin: 'null' });
  };

  const notifications = [];
  const figma = {
    apiVersion: '1.0.0',
    editorType: 'figma',
    mode: 'default',
    command: '',
    pluginId: '1662131506342078142',
    fileKey: file.fileKey,
    mixed: MIXED,
    skipInvisibleInstanceChildren: false,
    root: file.root,
    get currentPage() {
      return file.currentPage;
    },
    set currentPage(_p) {
      throw new Error('Setting figma.currentPage is not supported with documentAccess: dynamic-page. Use figma.setCurrentPageAsync instead.');
    },
    async setCurrentPageAsync(p) {
      file.currentPage = p;
      p._loaded = true;
      fire('currentpagechange');
    },
    showUI: (html, opts) => hooks.show?.(html, opts),
    ui,
    on,
    off,
    once: (type, cb) => {
      const w = (p) => {
        off(type, w);
        cb(p);
      };
      on(type, w);
    },
    notify(message, opts) {
      notifications.push({ message: String(message), error: !!opts?.error, at: Date.now() });
      hooks.notify?.(String(message), opts);
      return { cancel() {} };
    },
    closePlugin: () => hooks.close?.(),
    async loadAllPagesAsync() {
      for (const p of file.root.children) p._loaded = true;
    },
    getNodeById() {
      throw new Error('Cannot call with documentAccess: dynamic-page. Use figma.getNodeByIdAsync instead.');
    },
    async getNodeByIdAsync(id) {
      if (id === file.root.id) return file.root;
      return file.nodes.get(String(id)) ?? null;
    },
    async loadFontAsync(f) {
      const key = `${f.family}|${f.style}`;
      if (file.missingFonts.has(key)) throw new Error(`The font "${f.family} ${f.style}" could not be loaded`);
      file.loadedFonts.add(key);
    },
    async listAvailableFontsAsync() {
      return [{ fontName: { family: 'Inter', style: 'Regular' } }, { fontName: { family: 'Inter', style: 'Bold' } }];
    },
    createRectangle: () => created(makeNode(file, 'RECTANGLE')),
    createEllipse: () => created(makeNode(file, 'ELLIPSE')),
    createPolygon: () => created(makeNode(file, 'POLYGON')),
    createStar: () => created(makeNode(file, 'STAR')),
    createLine: () => created(makeNode(file, 'LINE', { height: 0.01 })),
    createVector: () => created(makeNode(file, 'VECTOR')),
    createFrame: () => created(makeNode(file, 'FRAME')),
    createComponent: () => created(makeNode(file, 'COMPONENT')),
    createSection: () => created(makeNode(file, 'SECTION')),
    combineAsVariants(components, parent) {
      if (!components.length || components.some((c) => c.type !== 'COMPONENT')) throw new Error('in combineAsVariants: Expected every node to be a component');
      const set = makeNode(file, 'COMPONENT_SET');
      // A new set is drawn with its own dashed outline and corner radius (the chrome the
      // server leaves out of token coverage, semantic/normalize.ts)
      set.cornerRadius = 5;
      set.strokes = [solid({ r: 151 / 255, g: 71 / 255, b: 1 })];
      set.dashPattern = [10, 5];
      (parent ?? file.currentPage)._append(set);
      for (const c of components) set._append(c);
      file.emit('documentchange', { type: 'CREATE', id: set.id });
      return set;
    },
    createText: () => created(makeNode(file, 'TEXT', { width: 0, height: 14 })),
    createSlice: () => created(makeNode(file, 'SLICE')),
    createNodeFromSvg: () => created(makeNode(file, 'FRAME', { name: 'svg' })),
    createPage() {
      const p = makeNode(file, 'PAGE');
      file.root._append(p);
      return p;
    },
    group(nodes, parent) {
      const g = makeNode(file, 'GROUP');
      parent.appendChild(g);
      for (const n of nodes) g._append(n);
      return g;
    },
    flatten(nodes, parent) {
      const v = makeNode(file, 'VECTOR');
      (parent ?? file.currentPage)._append(v);
      for (const n of nodes) n.remove();
      return v;
    },
    createImage: (bytes) => ({ hash: `fake-${bytes?.length ?? 0}`, getBytesAsync: async () => bytes, getSizeAsync: async () => ({ width: 1, height: 1 }) }),
    async createImageAsync(url) {
      return { hash: `fake-${String(url).length}`, getSizeAsync: async () => ({ width: 1, height: 1 }) };
    },
    getImageByHash: () => null,
    base64Encode: (bytes) => Buffer.from(bytes).toString('base64'),
    base64Decode: (s) => new Uint8Array(Buffer.from(s, 'base64')),
    getSelectionColors: () => ({ paints: [], styles: [] }),
    async getStyleByIdAsync(id) {
      return file.styles.get(id) ?? null;
    },
    createPaintStyle: () => makePaintStyle(file),
    async getLocalPaintStylesAsync() {
      return [...file.styles.values()].filter((s) => s.type === 'PAINT');
    },
    async getLocalTextStylesAsync() {
      return [];
    },
    async getLocalEffectStylesAsync() {
      return [];
    },
    async getLocalGridStylesAsync() {
      return [];
    },
    async importComponentByKeyAsync(key) {
      throw new Error(`Could not find a published component with key "${key}"`);
    },
    async importStyleByKeyAsync(key) {
      throw new Error(`Could not find a published style with key "${key}"`);
    },
    async setFileThumbnailNodeAsync() {},
    viewport: {
      center: { x: 0, y: 0 },
      zoom: 1,
      bounds: { x: -500, y: -400, width: 1000, height: 800 },
      scrollAndZoomIntoView() {},
    },
    clientStorage: {
      async getAsync(k) {
        return clone(machine.storage.get(k));
      },
      async setAsync(k, v) {
        machine.storage.set(k, clone(v));
      },
      async deleteAsync(k) {
        machine.storage.delete(k);
      },
      async keysAsync() {
        return [...machine.storage.keys()];
      },
    },
    variables: {
      async getVariableByIdAsync(id) {
        return file.variables.get(id) ?? file.removedVariables.get(id) ?? null;
      },
      async getVariableCollectionByIdAsync(id) {
        return file.collections.get(id) ?? null;
      },
      async getLocalVariablesAsync(type) {
        return [...file.variables.values()].filter((v) => !type || v.resolvedType === type);
      },
      async getLocalVariableCollectionsAsync() {
        return [...file.collections.values()];
      },
      createVariableCollection: (name) => makeCollection(file, name),
      createVariable(name, collection, type) {
        const c = typeof collection === 'string' ? file.collections.get(collection) : collection;
        if (!c) throw new Error('createVariable: collection not found');
        return makeVariable(file, name, c, type);
      },
      createVariableAlias: (v) => ({ type: 'VARIABLE_ALIAS', id: v.id }),
      setBoundVariableForPaint: (paint, field, v) => ({ ...paint, boundVariables: { ...(paint.boundVariables ?? {}), [field]: { type: 'VARIABLE_ALIAS', id: v.id } } }),
      setBoundVariableForEffect: (e, field, v) => ({ ...e, boundVariables: { ...(e.boundVariables ?? {}), [field]: { type: 'VARIABLE_ALIAS', id: v.id } } }),
      async importVariableByKeyAsync(key) {
        throw new Error(`Could not find a published variable with key "${key}"`);
      },
    },
    teamLibrary: {
      async getAvailableLibraryVariableCollectionsAsync() {
        return [];
      },
      async getVariablesInLibraryCollectionAsync() {
        return [];
      },
    },
  };
  return {
    figma,
    deliver,
    notifications,
    fire,
    detach: () => file.listeners.delete(sink),
  };
}
