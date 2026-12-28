export function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = 'p47-' + cls;
  if (text != null) node.textContent = text;
  return node;
}
export function button(text, handler, cls) {
  const b = el('button', cls, text);
  b.type = 'button';
  b.onclick = handler;
  return b;
}
export function choice(parent, name, label, values, value, onchange) {
  const field = el('label', 'choice', label);
  const select = el('select');
  select.name = name;
  for (const [key, text] of Object.entries(values)) select.add(new Option(text, key));
  select.value = value;
  select.onchange = onchange;
  field.append(select);
  parent.append(field);
  return select;
}
