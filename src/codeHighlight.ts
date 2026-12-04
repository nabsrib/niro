/**
 * Colors for code blocks: a small tokenizer (no library) that marks comments,
 * strings, numbers, keywords, function names and HTML tags for a few common
 * languages. Pure; the board and image export draw the same tokens.
 */

export type TokenKind = 'com' | 'str' | 'num' | 'kw' | 'fn' | 'tag' | 'attr';
export interface Token {
  text: string;
  kind?: TokenKind;
}

export const CODE_LANGS: { id: string; label: string }[] = [
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'json', label: 'JSON' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'sql', label: 'SQL' },
  { id: 'bash', label: 'Shell' },
  { id: 'java', label: 'Java / C# / C++' },
  { id: 'plain', label: 'Plain text' },
];

/** Colors for each kind of token (on the dark code background). */
export const TOKEN_COLORS: Record<TokenKind, string> = {
  com: '#7F849C',
  str: '#A6E3A1',
  num: '#FAB387',
  kw: '#CBA6F7',
  fn: '#89B4FA',
  tag: '#F38BA8',
  attr: '#F9E2AF',
};

const words = (s: string) => new Set(s.split(' '));
const KEYWORDS: Record<string, Set<string>> = {
  javascript: words(
    'const let var function return if else for while do switch case break continue new class extends import export from default async await try catch finally throw typeof instanceof in of this null undefined true false yield delete void super static get set',
  ),
  python: words(
    'def return if elif else for while in not and or is class import from as with try except finally raise lambda pass break continue global nonlocal yield async await None True False self print',
  ),
  sql: words(
    'select from where and or not insert into values update set delete create table drop alter join left right inner outer on group by order having limit offset as distinct null is in like between primary key foreign references index view union all case when then else end',
  ),
  bash: words('if then else elif fi for while do done case esac function in echo exit return export local cd ls rm cp mv mkdir sudo npm git'),
  java: words(
    'public private protected class interface extends implements static final void int long double float boolean char string new return if else for while do switch case break continue try catch finally throw throws import package this null true false using namespace var async await',
  ),
  css: words('important media import from to'),
  json: words('true false null'),
};
KEYWORDS.typescript = new Set([...KEYWORDS.javascript, ...words('type interface enum implements private public protected readonly as keyof never unknown any number string boolean')]);

/** Split code into colored tokens for `lang` (unknown languages get light, generic coloring). */
export function highlight(code: string, lang = 'plain'): Token[] {
  if (lang === 'plain') return [{ text: code }];
  if (lang === 'html') return highlightHtml(code);
  const kw = KEYWORDS[lang] ?? new Set<string>();
  const hashComments = lang === 'python' || lang === 'bash';
  const sqlComments = lang === 'sql';
  const caseless = lang === 'sql';
  // One pattern, alternatives in priority order.
  const re = new RegExp(
    [
      hashComments ? '#[^\\n]*' : sqlComments ? '--[^\\n]*' : '\\/\\/[^\\n]*',
      '\\/\\*[\\s\\S]*?\\*\\/',
      '"(?:\\\\.|[^"\\\\\\n])*"',
      "'(?:\\\\.|[^'\\\\\\n])*'",
      '`(?:\\\\.|[^`\\\\])*`',
      '\\b\\d+(?:\\.\\d+)?\\b',
      '[A-Za-z_$][\\w$]*',
    ].join('|'),
    'g',
  );
  const out: Token[] = [];
  let last = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m.index > last) out.push({ text: code.slice(last, m.index) });
    const t = m[0];
    let kind: TokenKind | undefined;
    if (t.startsWith('//') || t.startsWith('/*') || (hashComments && t.startsWith('#')) || (sqlComments && t.startsWith('--'))) kind = 'com';
    else if (/^["'`]/.test(t)) kind = lang === 'json' && code[m.index + t.length] === ':' ? 'attr' : 'str';
    else if (/^\d/.test(t)) kind = 'num';
    else if (kw.has(caseless ? t.toLowerCase() : t)) kind = 'kw';
    else if (code[m.index + t.length] === '(') kind = 'fn';
    out.push(kind ? { text: t, kind } : { text: t });
    last = m.index + t.length;
  }
  if (last < code.length) out.push({ text: code.slice(last) });
  return out;
}

function highlightHtml(code: string): Token[] {
  const re = /<!--[\s\S]*?-->|<\/?[A-Za-z][\w-]*|\s[\w-:]+(?==)|"[^"]*"|'[^']*'|\/?>/g;
  const out: Token[] = [];
  let last = 0;
  for (let m = re.exec(code); m; m = re.exec(code)) {
    if (m.index > last) out.push({ text: code.slice(last, m.index) });
    const t = m[0];
    const kind: TokenKind = t.startsWith('<!--') ? 'com' : t.startsWith('<') || t.endsWith('>') ? 'tag' : /^["']/.test(t) ? 'str' : 'attr';
    out.push({ text: t, kind });
    last = m.index + t.length;
  }
  if (last < code.length) out.push({ text: code.slice(last) });
  return out;
}
