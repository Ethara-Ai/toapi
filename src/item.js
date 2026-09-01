/**
 * Port of `toapi.item`.
 *
 * Python collects the Selector attributes in `__init_subclass__`, a hook that
 * fires the moment a subclass is created. JS has no equivalent, so collection
 * is deferred to `collectFields`, which every entry point (the `Api`
 * decorators and `parse`) calls before touching a class. It runs exactly once
 * per class, so the observable behaviour is the same:
 *
 *   - Selector statics move from the class onto `cls.__fields__` and are
 *     deleted from the class itself.
 *   - `_list` / `_site` / `_selector` are reset to null *on the subclass*, so
 *     nothing leaks in from a parent class the way JS static inheritance
 *     would otherwise allow.
 */

import { HTMLParsing, Selector } from "./htmlparsing.js";

const COLLECTED = Symbol("toapi.fields.collected");

/**
 * Runs the `__init_subclass__` work for `cls` if it has not run yet.
 * @param {typeof Item} cls
 * @returns {typeof Item} cls, for chaining inside decorators.
 */
export function collectFields(cls) {
  if (Object.hasOwn(cls, COLLECTED)) return cls;

  const fields = {};
  for (const name of Object.getOwnPropertyNames(cls)) {
    const descriptor = Object.getOwnPropertyDescriptor(cls, name);
    // `vars(cls)` only sees plain values; a getter could have side effects, so
    // leave accessors alone.
    if (descriptor.get !== undefined || descriptor.set !== undefined) continue;
    if (descriptor.value instanceof Selector) {
      fields[name] = descriptor.value;
      delete cls[name];
    }
  }

  Object.defineProperty(cls, COLLECTED, { value: true });
  cls.__fields__ = fields;
  cls._list = null;
  cls._site = null;
  cls._selector = null;
  return cls;
}

export class Item {
  static _list = null;
  static _site = null;
  static _selector = null;
  /** @type {Record<string, Selector>} */
  static __fields__ = {};

  /**
   * Parses `html` into a dict, or a list of dicts when the Item was marked
   * with `api.list(...)`.
   */
  static parse(html) {
    collectFields(this);
    if (this._list) {
      const result = new HTMLParsing(html).list(this._selector, this.__fields__);
      return result.map((item) => this._clean(item));
    }
    return this._clean(new HTMLParsing(html).detail(this.__fields__));
  }

  /**
   * Applies each `clean_<field>` hook. Python looks the method up on the class
   * and calls it with the class as `self`; the JS lookup walks the prototype
   * chain first (normal methods) and then the class itself (static methods),
   * binding `this` to the class in both cases.
   */
  static _clean(item) {
    for (const name of Object.keys(this.__fields__)) {
      const clean = this._cleanerFor(name);
      if (clean !== undefined) item[name] = clean.call(this, item[name]);
    }
    return item;
  }

  /** @returns {Function|undefined} */
  static _cleanerFor(name) {
    const key = `clean_${name}`;
    const fromPrototype = this.prototype?.[key];
    if (typeof fromPrototype === "function") return fromPrototype;
    const fromClass = this[key];
    if (typeof fromClass === "function") return fromClass;
    return undefined;
  }
}
