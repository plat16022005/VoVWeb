import fs from 'node:fs';

function tryParseJsonObject(raw: string): string | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return JSON.stringify(parsed);
    }
  } catch {
    // Incomplete or invalid JSON block
  }
  return null;
}

export function parseEnvContent(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!key) continue;
    const rawVal = line.slice(eqIndex + 1).trim();

    let quoteChar: '"' | "'" | '' = '';
    let jsonStart = rawVal;
    if (
      (rawVal.startsWith("'{") || rawVal.startsWith('"{')) &&
      !(rawVal.startsWith("'") && rawVal.endsWith("'")) &&
      !(rawVal.startsWith('"') && rawVal.endsWith('"'))
    ) {
      quoteChar = rawVal[0] as '"' | "'";
      jsonStart = rawVal.slice(1).trimStart();
    } else if (
      (rawVal.startsWith("'{") && rawVal.endsWith("'")) ||
      (rawVal.startsWith('"{') && rawVal.endsWith('"'))
    ) {
      quoteChar = rawVal[0] as '"' | "'";
      jsonStart = rawVal.slice(1, -1).trim();
    }

    if (jsonStart.startsWith('{')) {
      const singleParsed = tryParseJsonObject(jsonStart);
      if (singleParsed !== null) {
        result[key] = singleParsed;
        continue;
      }

      let buffer = jsonStart;
      let matchedIndex = -1;
      for (let j = i + 1; j < lines.length; j += 1) {
        buffer += `\n${lines[j]}`;
        let candidate = buffer.trim();
        if (quoteChar && candidate.endsWith(quoteChar)) {
          candidate = candidate.slice(0, -1).trim();
        }
        const multiParsed = tryParseJsonObject(candidate);
        if (multiParsed !== null) {
          result[key] = multiParsed;
          matchedIndex = j;
          break;
        }
      }

      if (matchedIndex >= 0) {
        i = matchedIndex;
        continue;
      }
    }

    let val = rawVal;
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    result[key] = val;
  }

  return result;
}

export function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const content = fs.readFileSync(filePath, 'utf-8');
  return parseEnvContent(content);
}
