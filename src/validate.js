// R7 and R9: the rules of the four fields the desk may send. Each rule returns the clean value, or a message.
import { CATEGORIES } from './data.js';

const STATUSES = ['waiting', 'returned'];

// Spaces at the ends are removed, then the length (in characters) must be between min and max.
function trimmedText(min, max) {
  const message = `${min} to ${max} characters.`;
  return (value) => {
    if (typeof value !== 'string') return { error: `Must be a string of ${message}` };
    const text = value.trim();
    const length = [...text].length;
    if (length < min || length > max) return { error: `Must be ${message}` };
    return { value: text };
  };
}

const oneOf = (allowed) => (value) => (
  typeof value === 'string' && allowed.includes(value)
    ? { value }
    : { error: `Must be one of: ${allowed.join(', ')}.` }
);

const RULES = {
  title: trimmedText(3, 80),
  place: trimmedText(1, 60),
  category: oneOf(CATEGORIES),
  status: oneOf(STATUSES),
};

// A JSON body that is not an object (an array, a number, no body at all) has none of the fields.
const asObject = (body) => (body !== null && typeof body === 'object' && !Array.isArray(body) ? body : {});

// `names`: the fields to look at. `required`: a missing one is invalid (R7); otherwise a missing one is skipped (R9).
function check(body, names, required) {
  const source = asObject(body);
  const values = {};
  const fields = {};
  for (const name of names) {
    if (!Object.hasOwn(source, name)) {
      if (required) fields[name] = RULES[name](undefined).error;
      continue;
    }
    const result = RULES[name](source[name]);
    if ('error' in result) fields[name] = result.error;
    else values[name] = result.value;
  }
  return { values, fields };
}

// R7: title, place and category, all required. Any other field is dropped.
export const checkNewItem = (body) => check(body, ['title', 'place', 'category'], true);

// R9: any of the four, each checked only if sent. Any other field is dropped.
export const checkChanges = (body) => check(body, ['title', 'place', 'category', 'status'], false);
