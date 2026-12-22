// RFC 4180 fields, including quoted commas, escaped quotes and embedded line breaks.
export function* csvRows(text) {
  let field = "", row = [], quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { field += '"'; index++; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(field); field = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index++;
      row.push(field); if (row.some(value => value !== "")) yield row;
      row = []; field = "";
    } else field += char;
  }
  if (quoted) throw new Error("Unclosed CSV field.");
  if (field || row.length) { row.push(field); yield row; }
}
