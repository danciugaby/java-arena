// ===== Java Arena: challenge definitions (bilingual) =====
const Arena = (() => {
  const M = (typeof MiniJava !== 'undefined') ? MiniJava : require('../dist/minijava.js');

  // ---------- helpers ----------
  function stripComments(src) {
    return src.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, m => (m[0] === '/' ? ' ' : m));
  }
  function codeSize(src) { return stripComments(src).replace(/\s+/g, '').length; }
  function codeOnly(src) { return stripComments(src).replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'/g, m => (m[0] === '"' ? '""' : "'c'")); }
  function hasLoop(src) { return /\b(for|while|do)\b/.test(codeOnly(src)); }
  const fmtNum = (x) => M.fmtDouble(x);
  const L = (ro, en) => ({ ro, en });

  class TestFail extends Error { constructor(msg, got, want) { super(msg); this.got = got; this.want = want; } }
  // context handed to each test: a fresh interpreter loaded with the player's code
  function makeCtx(code, extra) {
    const loaded = M.load(code, extra || {});
    if (loaded.error) return { error: loaded.error };
    const I = loaded.interp;
    const wrap = (fn) => {
      const r = I.guard(fn);
      if (!r.ok) { const e = new TestFail(r.kind === 'compile' ? M.formatError(r, code) : (r.text || 'error')); e.javaErr = r; throw e; }
      return r.value;
    };
    const ctx = {
      I, M,
      call: (name, ...args) => wrap(() => I.callByName(name, args)),
      obj: (cls, ...args) => wrap(() => I.newObject(cls, args)),
      inv: (o, name, ...args) => wrap(() => I.call(o, name, args)),
      str: (v) => I.toStr(v),
      list: (a) => M.list(a),
      ints: (a) => M.intArr(a),
      strs: (a) => M.strArr(a),
      dbl: (x) => M.dbl(x),
      main: (stdin, args) => { I.stdinText = stdin || ''; I.stdinPos = 0; I.opts.args = args || null; const r = I.runMain(); if (!r.ok) { const e = new TestFail(r.text); e.javaErr = r; e.out = I.stdout(); throw e; } return I.stdout(); },
      expectThrow: (fn, exName) => {
        const r = I.guard(fn);
        if (r.ok) throw new TestFail('expected exception', 'returned ' + I.toStr(r.value), exName);
        if (r.kind !== 'exception') throw new TestFail(r.text);
        if (!I.isInstance(r.ex, exName)) throw new TestFail('wrong exception', r.exName + (r.message ? ': ' + r.message : ''), exName);
        return r.ex;
      },
      cls: (n) => I.classes.get(n),
      map: (kind, entries) => { const m = new M.JMap(kind); for (const [k, v] of entries) m.put(I, k, v); return m; },
    };
    return ctx;
  }
  const eq = (got, want) => ({ pass: got === want, got, want });
  const near = (got, want, tol = 1e-6) => ({ pass: typeof got === 'number' && Math.abs(got - want) <= tol, got: typeof got === 'number' ? fmtNum(got) : String(got), want: fmtNum(want) });
  const asNum = (v) => (v && typeof v === 'object' && 'v' in v) ? v.v : v;
  const mapEntries = (I, m) => m && m.entries ? m.entries(I).map(e => I.toStr(e.k) + '=' + I.toStr(e.v)) : null;

  // ---------- robot world ----------
  const DIRS = { '^': [-1, 0], '>': [0, 1], 'v': [1, 0], '<': [0, -1] };
  const ORDER = ['^', '>', 'v', '<'];
  function parseMap(rows) {
    const g = rows.map(r => r.split(''));
    let start = null; const gems = [];
    g.forEach((row, y) => row.forEach((c, x) => {
      if (DIRS[c]) { start = { y, x, d: ORDER.indexOf(c) }; row[x] = '.'; }
      if (c === 'G') gems.push(y + ',' + x);
    }));
    return { g, start, gems };
  }
  class Robot {
    constructor(map, limit) {
      const m = parseMap(map.rows);
      this.g = m.g; this.y = m.start.y; this.x = m.start.x; this.d = m.start.d;
      this.gems = new Set(m.gems); this.total = m.gems.length; this.picked = 0;
      this.actions = 0; this.limit = limit || 400; this.trace = [{ t: 'start', y: this.y, x: this.x, d: this.d }];
      this.crashed = false;
    }
    cell(y, x) { return (this.g[y] && this.g[y][x]) || '#'; }
    look(rel) { const d = ORDER[(this.d + rel + 4) % 4]; const [dy, dx] = DIRS[d]; return this.cell(this.y + dy, this.x + dx) !== '#'; }
    jtype() { return 'Robot'; }
    isA(t) { return t === 'Robot' || t === 'Object'; }
    toJava() { return `Robot[x=${this.x}, y=${this.y}, gems=${this.picked}/${this.total}]`; }
    jm(n, args, I, node) {
      const fail = (msg) => { this.crashed = true; this.trace.push({ t: 'crash', y: this.y, x: this.x, d: this.d }); I.throwJava('IllegalStateException', msg); };
      switch (n) {
        case 'move': {
          this.actions++; if (this.actions > this.limit) { this.trace.push({ t: 'battery' }); I.throwJava('IllegalStateException', 'battery empty: more than ' + this.limit + ' actions'); }
          if (!this.look(0)) fail('robot hit a wall at (' + this.x + ',' + this.y + ')');
          const [dy, dx] = DIRS[ORDER[this.d]]; this.y += dy; this.x += dx;
          this.trace.push({ t: 'move', y: this.y, x: this.x, d: this.d, ln: I.ln }); return undefined;
        }
        case 'turnLeft': case 'turnRight': {
          this.actions++; if (this.actions > this.limit) { this.trace.push({ t: 'battery' }); I.throwJava('IllegalStateException', 'battery empty: more than ' + this.limit + ' actions'); }
          this.d = (this.d + (n === 'turnLeft' ? 3 : 1)) % 4;
          this.trace.push({ t: 'turn', y: this.y, x: this.x, d: this.d, ln: I.ln }); return undefined;
        }
        case 'pickGem': {
          this.actions++; if (this.actions > this.limit) { this.trace.push({ t: 'battery' }); I.throwJava('IllegalStateException', 'battery empty'); }
          const k = this.y + ',' + this.x;
          if (this.gems.has(k)) { this.gems.delete(k); this.picked++; this.trace.push({ t: 'pick', y: this.y, x: this.x, d: this.d, ln: I.ln }); }
          else this.trace.push({ t: 'miss', y: this.y, x: this.x, d: this.d, ln: I.ln });
          return undefined;
        }
        case 'frontIsClear': return this.look(0);
        case 'leftIsClear': return this.look(-1);
        case 'rightIsClear': return this.look(1);
        case 'onGem': return this.gems.has(this.y + ',' + this.x);
        case 'atExit': return this.cell(this.y, this.x) === 'E';
        case 'gemsLeft': return this.gems.size;
        case 'actions': return this.actions;
        case 'toString': return this.toJava();
      }
      I.semErr(`cannot find symbol\n  symbol:   method ${n}()\n  location: class Robot\n  (available: move, turnLeft, turnRight, pickGem, frontIsClear, leftIsClear, rightIsClear, onGem, atExit, gemsLeft)`, node.ln);
    }
  }
  function runRobot(code, map) {
    const robot = new Robot(map);
    const loaded = M.load(code, { globals: { robot }, maxSteps: 400000 });
    if (loaded.error) return { compile: loaded.error, robot };
    const I = loaded.interp;
    const r = I.runMain();
    const atExit = robot.cell(robot.y, robot.x) === 'E';
    const ok = r.ok && atExit && robot.gems.size === 0;
    let why = '';
    if (!r.ok) why = r.text;
    else if (!atExit) why = 'not-exit';
    else if (robot.gems.size) why = 'gems';
    return { ok, robot, res: r, why, out: I.stdout() + I.stderr(), actions: robot.actions };
  }
  const ROBOT_MAPS = [
    { name: L('Coridorul', 'The corridor'), rows: ['#########', '#>..G..E#', '#########'] },
    { name: L('Colțul', 'The corner'), rows: ['#######', '#>.G..#', '#####.#', '#####G#', '#####.#', '#####E#', '#######'] },
    { name: L('Serpentina', 'The serpentine'), rows: ['###########', '#>...#....#', '####.#.##.#', '####.#.##.#', '####...##G#', '#########.#', '#E....G...#', '###########'] },
  ];
  const ROBOT_HIDDEN = [
    { name: L('Spirala', 'The spiral'), rows: ['#########', '#>......#', '#######.#', '#...G.#.#', '#.###.#.#', '#.#E..#.#', '#.#####.#', '#..G....#', '#########'] },
    { name: L('Fântâna', 'The well'), rows: ['#######', '#E#...#', '#.#.#G#', '#.#.#.#', '#.G.#^#', '#######'] },
    { name: L('Fundătura', 'The dead end'), rows: ['########', '#..G..E#', '#.######', '#v######', '########'] },
  ];

  // ---------- leagues ----------
  const LEAGUES = ['wood', 'bronze', 'silver', 'gold', 'legend'];
  const LEAGUE_NAME = { wood: L('Lemn', 'Wood'), bronze: L('Bronz', 'Bronze'), silver: L('Argint', 'Silver'), gold: L('Aur', 'Gold'), legend: L('Legendă', 'Legend') };
  const LEAGUE_XP = { none: 0, wood: 10, bronze: 25, silver: 45, gold: 70, legend: 100 };

  // ---------- challenge list (built on the course book's exercises and labs) ----------
  const C = [];
  const arrOf = (cls, items) => new M.JArray({ n: cls, args: [], dims: 0 }, items);
  const namesOf = (c, list) => '[' + list.a.map(o => c.str(o)).join(', ') + ']';
  // the body of method `name` (string literals blanked, comments removed); '' if not found
  const methodBody = (src, name) => {
    const s = codeOnly(src); const m = new RegExp('[\\w>\\]]\\s+' + name + '\\s*\\([^)]*\\)\\s*(throws[^{]*)?\\{').exec(s);
    if (!m) return '';
    let i = m.index + m[0].length, d = 1; const st = i;
    while (i < s.length && d) { if (s[i] === '{') d++; else if (s[i] === '}') d--; i++; }
    return s.slice(st, i - 1);
  };

  // ===== Ch 2 · Lab 1: first program =====
  C.push({
    id: 'hello', ch: 2, kind: 'tests', icon: 'terminal',
    src: L('Laboratorul 1 · cerințele 4–5', 'Laboratory 1 · requirements 4–5'),
    title: L('Hello Java!', 'Hello Java!'),
    blurb: L('Primul program din carte, apoi argumentele din linia de comandă. Cu cât mai scurt, cu atât mai bine.', 'The book\'s first program, then the command line arguments. The shorter, the better.'),
    statement: L(
      `<p>Pornește de la clasa <code>Example</code> din capitolul 2 și rezolvă cerințele 4 și 5 din Laboratorul 1:</p><ul><li>afișează <code>Hello Java!</code> pe prima linie;</li><li>apoi afișează fiecare argument din linia de comandă (<code>args</code>) pe câte o linie.</li></ul><p>Pentru <code>java Example Ana Ion</code> ieșirea este:</p><pre>Hello Java!
Ana
Ion</pre><p class="note">Ligile superioare cer cod mai scurt (caracterele se numără fără spații și comentarii). Indiciu: fișierul compact din Java 25, cu <code>void main(String[] args)</code> și <code>IO.println()</code>.</p>`,
      `<p>Start from the <code>Example</code> class in chapter 2 and solve requirements 4 and 5 of Laboratory 1:</p><ul><li>print <code>Hello Java!</code> on the first line;</li><li>then print each command line argument (<code>args</code>) on its own line.</li></ul><p>For <code>java Example Ana Ion</code> the output is:</p><pre>Hello Java!
Ana
Ion</pre><p class="note">Higher leagues need shorter code (characters are counted without whitespace and comments). Hint: the Java 25 compact source file, with <code>void main(String[] args)</code> and <code>IO.println()</code>.</p>`),
    starter: `/*
This is the first program
That will be written in a file Example.java
*/
class Example {
    // To start a Java program we need a main function.
    public static void main(String args[]) {
        System.out.println("Hello Java!");
        // TODO: display the command line arguments
    }
}
`,
    ref: `void main(String[] a){IO.println("Hello Java!");for(var s:a)IO.println(s);}`,
    tests: [
      { name: L('Fără argumente', 'No arguments'), show: 'java Example', want: 'Hello Java!', run: (c) => eq(c.main('', []).trimEnd(), 'Hello Java!') },
      { name: L('Două argumente', 'Two arguments'), show: 'java Example Ana Ion', want: 'Hello Java!\nAna\nIon', run: (c) => eq(c.main('', ['Ana', 'Ion']).trimEnd(), 'Hello Java!\nAna\nIon') },
    ],
    validators: [
      { name: L('Trei argumente', 'Three arguments'), run: (c) => eq(c.main('', ['Material', 'Resistance', '2231']).trimEnd(), 'Hello Java!\nMaterial\nResistance\n2231') },
      { name: L('Argument cu diacritice', 'Argument with diacritics'), run: (c) => eq(c.main('', ['Ștefan']).trimEnd(), 'Hello Java!\nȘtefan') },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    bonus: [
      { league: 'silver', label: L('cod ≤ 170 caractere', 'code ≤ 170 characters'), check: (x) => x.size <= 170 },
      { league: 'gold', label: L('cod ≤ 120 caractere', 'code ≤ 120 characters'), check: (x) => x.size <= 120 },
      { league: 'legend', label: L('cod ≤ 80 caractere (Java 25)', 'code ≤ 80 characters (Java 25)'), check: (x) => x.size <= 80 },
    ],
    hints: [L('Parcurge argumentele cu <code>for (String s : args)</code>.', 'Walk through the arguments with <code>for (String s : args)</code>.'),
      L('Capitolul 2, „A simpler first program”: un fișier poate conține doar <code>void main() { IO.println("Hello Java!"); }</code>.', 'Chapter 2, "A simpler first program": a file can contain just <code>void main() { IO.println("Hello Java!"); }</code>.')],
  });

  // ===== Ch 2 · Exercise 5: password validator =====
  C.push({
    id: 'password', ch: 2, kind: 'tests', icon: 'key',
    src: L('Cap. 2 · Exercițiul 5', 'Ch. 2 · Exercise 5'),
    title: L('Validatorul de parole', 'The Password Validator'),
    blurb: L('Regulile din exercițiul 5: lungime, majuscule, minuscule, cifre.', 'The rules from exercise 5: length, uppercase, lowercase, digits.'),
    statement: L(
      `<p>Exercițiul 5 din capitolul 2. O parolă este validă dacă:</p><ul><li>are cel puțin 8 caractere;</li><li>conține cel puțin o literă mare;</li><li>conține cel puțin o literă mică;</li><li>conține cel puțin o cifră (0–9).</li></ul><p>Scrie:</p><pre>static boolean isValid(String password)
static String check(String password)  // "OK" sau prima regulă încălcată, în ordinea de mai sus:
                                      // "too short", "no uppercase", "no lowercase", "no digit"</pre><p class="note">Liga Argint se câștigă fără expresii regulate: folosește <code>Character.isUpperCase()</code>, <code>isLowerCase()</code>, <code>isDigit()</code>.</p>`,
      `<p>Exercise 5 of chapter 2. A password is valid if it:</p><ul><li>is at least 8 characters long;</li><li>contains at least one uppercase letter;</li><li>contains at least one lowercase letter;</li><li>contains at least one digit (0–9).</li></ul><p>Write:</p><pre>static boolean isValid(String password)
static String check(String password)  // "OK" or the first rule broken, in the order above:
                                      // "too short", "no uppercase", "no lowercase", "no digit"</pre><p class="note">The Silver league needs no regular expressions: use <code>Character.isUpperCase()</code>, <code>isLowerCase()</code>, <code>isDigit()</code>.</p>`),
    starter: `public class Main {
    static boolean isValid(String password) {
        return password.length() >= 8; // TODO: the other three rules
    }

    static String check(String password) {
        return "OK"; // TODO
    }

    public static void main(String[] args) {
        System.out.println(isValid("Java2026x"));
        System.out.println(check("java"));
    }
}
`,
    ref: `public class Main{static String check(String p){if(p.length()<8)return "too short";boolean u=false,l=false,d=false;for(char c:p.toCharArray()){u|=Character.isUpperCase(c);l|=Character.isLowerCase(c);d|=Character.isDigit(c);}return !u?"no uppercase":!l?"no lowercase":!d?"no digit":"OK";}static boolean isValid(String p){return check(p).equals("OK");}}`,
    tests: [
      { name: L('Parolă bună', 'Good password'), show: 'isValid("Java2026x")', want: 'true', run: (c) => eq(c.call('isValid', 'Java2026x'), true) },
      { name: L('Fără majusculă', 'No uppercase'), show: 'isValid("java2026"), check("java2026")', want: 'false, no uppercase', run: (c) => eq(`${c.call('isValid', 'java2026')}, ${c.call('check', 'java2026')}`, 'false, no uppercase') },
      { name: L('Prea scurtă', 'Too short'), show: 'check("Ab1")', want: 'too short', run: (c) => eq(c.call('check', 'Ab1'), 'too short') },
      { name: L('Fără cifră', 'No digit'), show: 'check("Abcdefgh")', want: 'no digit', run: (c) => eq(c.call('check', 'Abcdefgh'), 'no digit') },
    ],
    validators: [
      { name: L('Fără minusculă', 'No lowercase'), run: (c) => eq(c.call('check', 'ABCDEFG1'), 'no lowercase') },
      { name: L('Șir gol', 'Empty string'), run: (c) => eq(`${c.call('isValid', '')}, ${c.call('check', '')}`, 'false, too short') },
      { name: L('Exact 8 caractere', 'Exactly 8 characters'), run: (c) => eq(c.call('check', 'Parola12'), 'OK') },
      { name: L('Ordinea regulilor', 'Rule order'), run: (c) => eq(c.call('check', '1234567'), 'too short') },
      { name: L('Diacritice', 'Diacritics'), run: (c) => eq(c.call('isValid', 'Ștefan2026'), true) },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    bonus: [
      { league: 'silver', label: L('fără expresii regulate (matches / replaceAll)', 'no regular expressions (matches / replaceAll)'), check: (x) => !/\.(matches|replaceAll)\s*\(|Pattern\./.test(codeOnly(x.code)) },
      { league: 'gold', label: L('cod ≤ 430 caractere', 'code ≤ 430 characters'), check: (x) => x.size <= 430 },
      { league: 'legend', label: L('cod ≤ 340 caractere', 'code ≤ 340 characters'), check: (x) => x.size <= 340 },
    ],
    hints: [L('Parcurge parola cu <code>for (char c : password.toCharArray())</code> și ține câte un <code>boolean</code> pentru fiecare regulă.', 'Walk through the password with <code>for (char c : password.toCharArray())</code> and keep a <code>boolean</code> per rule.'),
      L('<code>isValid</code> poate apela <code>check</code>: <code>return check(p).equals("OK");</code>', '<code>isValid</code> can call <code>check</code>: <code>return check(p).equals("OK");</code>')],
  });

  // ===== Ch 3 · Exercises 1–3: arrays =====
  C.push({
    id: 'arrays', ch: 3, kind: 'tests', icon: 'grid',
    src: L('Cap. 3 · Exercițiile 1–3', 'Ch. 3 · Exercises 1–3'),
    title: L('Vectori și matrice', 'Arrays and Matrices'),
    blurb: L('Elemente comune, vectori palindromici și sumele coloanelor unei matrice.', 'Common elements, palindromic arrays and the column sums of a matrix.'),
    statement: L(
      `<p>Primele trei exerciții de la finalul capitolului 3, cu exemplele din carte:</p><pre>static int commonElements(int[] a, int[] b)  // câte valori apar în ambii vectori
static boolean isPalindrome(int[] a)         // se citește la fel de la ambele capete
static int[] columnSums(int[][] m)           // suma fiecărei coloane</pre><ul><li><code>{12, 54, 2, 78, 36, 22, 92}</code> și <code>{33, 6, 19, 86, 54, 44, 20, 78}</code> au <b>2</b> elemente comune.</li><li><code>{23, 56, 79, 61, 34, 61, 79, 56, 23}</code> este palindrom, <code>{21, 44, 37, 90, 21, 44, 37}</code> nu.</li><li>Matricea <code>{{1, 1, 2}, {5, 0, 0}, {2, 3, 3}}</code> dă <code>{8, 4, 5}</code>.</li></ul><p>O valoare care se repetă se numără o singură dată la elementele comune.</p>`,
      `<p>The first three exercises at the end of chapter 3, with the book's examples:</p><pre>static int commonElements(int[] a, int[] b)  // how many values appear in both arrays
static boolean isPalindrome(int[] a)         // reads the same from both ends
static int[] columnSums(int[][] m)           // the sum of each column</pre><ul><li><code>{12, 54, 2, 78, 36, 22, 92}</code> and <code>{33, 6, 19, 86, 54, 44, 20, 78}</code> have <b>2</b> common elements.</li><li><code>{23, 56, 79, 61, 34, 61, 79, 56, 23}</code> is a palindrome, <code>{21, 44, 37, 90, 21, 44, 37}</code> is not.</li><li>The matrix <code>{{1, 1, 2}, {5, 0, 0}, {2, 3, 3}}</code> gives <code>{8, 4, 5}</code>.</li></ul><p>A value that repeats is counted once among the common elements.</p>`),
    starter: `import java.util.Arrays;

public class Main {
    static int commonElements(int[] a, int[] b) {
        int count = 0;
        // TODO
        return count;
    }

    static boolean isPalindrome(int[] a) {
        return false; // TODO
    }

    static int[] columnSums(int[][] m) {
        int[] sums = new int[m[0].length];
        // TODO
        return sums;
    }

    public static void main(String[] args) {
        int[][] m = {{1, 1, 2}, {5, 0, 0}, {2, 3, 3}};
        System.out.println(Arrays.toString(columnSums(m)));
    }
}
`,
    ref: `public class Main{static int commonElements(int[] a,int[] b){int n=0;for(int i=0;i<a.length;i++){boolean seen=false;for(int k=0;k<i;k++)if(a[k]==a[i])seen=true;if(seen)continue;for(int y:b)if(y==a[i]){n++;break;}}return n;}
static boolean isPalindrome(int[] a){for(int i=0,j=a.length-1;i<j;i++,j--)if(a[i]!=a[j])return false;return true;}
static int[] columnSums(int[][] m){int[] s=new int[m.length==0?0:m[0].length];for(int[] r:m)for(int j=0;j<r.length;j++)s[j]+=r[j];return s;}}`,
    tests: [
      { name: L('Elemente comune', 'Common elements'), show: 'commonElements({12, 54, 2, 78, 36, 22, 92}, {33, 6, 19, 86, 54, 44, 20, 78})', want: '2', run: (c) => eq(c.call('commonElements', c.ints([12, 54, 2, 78, 36, 22, 92]), c.ints([33, 6, 19, 86, 54, 44, 20, 78])), 2) },
      { name: L('Palindrom', 'Palindrome'), show: 'isPalindrome({23, 56, 79, 61, 34, 61, 79, 56, 23})', want: 'true', run: (c) => eq(c.call('isPalindrome', c.ints([23, 56, 79, 61, 34, 61, 79, 56, 23])), true) },
      { name: L('Nu e palindrom', 'Not a palindrome'), show: 'isPalindrome({21, 44, 37, 90, 21, 44, 37})', want: 'false', run: (c) => eq(c.call('isPalindrome', c.ints([21, 44, 37, 90, 21, 44, 37])), false) },
      { name: L('Sumele coloanelor', 'Column sums'), show: 'columnSums({{1, 1, 2}, {5, 0, 0}, {2, 3, 3}})', want: '[8, 4, 5]', run: (c) => { const m = [[1, 1, 2], [5, 0, 0], [2, 3, 3]]; const r = c.call('columnSums', new M.JArray({ n: 'int', args: [], dims: 1 }, m.map(row => c.ints(row)))); return eq(c.I.builtinStatic('Arrays', 'toString', [r], { ln: 0 }), '[8, 4, 5]'); } },
    ],
    validators: [
      { name: L('Valori repetate', 'Repeated values'), run: (c) => eq(c.call('commonElements', c.ints([1, 1, 2, 2]), c.ints([1, 3, 2])), 2) },
      { name: L('Fără elemente comune', 'Nothing in common'), run: (c) => eq(c.call('commonElements', c.ints([1, 2]), c.ints([])), 0) },
      { name: L('Palindrom de lungime pară', 'Even-length palindrome'), run: (c) => eq(`${c.call('isPalindrome', c.ints([4, 7, 7, 4]))}, ${c.call('isPalindrome', c.ints([5]))}, ${c.call('isPalindrome', c.ints([1, 2]))}`, 'true, true, false') },
      { name: L('Matrice 2×4', '2×4 matrix'), run: (c) => { const r = c.call('columnSums', new M.JArray({ n: 'int', args: [], dims: 1 }, [c.ints([1, 2, 3, 4]), c.ints([5, 6, 7, 8])])); return eq(c.I.builtinStatic('Arrays', 'toString', [r], { ln: 0 }), '[6, 8, 10, 12]'); } },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    bonus: [
      { league: 'silver', label: L('cod ≤ 700 caractere', 'code ≤ 700 characters'), check: (x) => x.size <= 700 },
      { league: 'gold', label: L('cod ≤ 560 caractere', 'code ≤ 560 characters'), check: (x) => x.size <= 560 },
      { league: 'legend', label: L('cod ≤ 460 caractere', 'code ≤ 460 characters'), check: (x) => x.size <= 460 },
    ],
    hints: [L('Pentru palindrom, compară <code>a[i]</code> cu <code>a[a.length - 1 - i]</code> până la mijloc.', 'For the palindrome, compare <code>a[i]</code> with <code>a[a.length - 1 - i]</code> up to the middle.'),
      L('O matrice este un vector de vectori: <code>for (int[] row : m)</code>, apoi <code>sums[j] += row[j]</code>.', 'A matrix is an array of arrays: <code>for (int[] row : m)</code>, then <code>sums[j] += row[j]</code>.')],
  });

  // ===== Ch 3 · Control structures: the crystal robot =====
  C.push({
    id: 'robot', ch: 3, kind: 'robot', icon: 'robot', featured: true,
    src: L('Cap. 3 · Structuri de control', 'Ch. 3 · Control structures'),
    title: L('Robotul de cristale', 'The Crystal Robot'),
    blurb: L('Ghidează robotul prin labirint cu bucle și condiții. Cât mai puține acțiuni!', 'Guide the robot through the maze with loops and conditions. Use as few actions as possible!'),
    statement: L(
      `<p>Robotul trebuie să <b>adune toate cristalele</b> și să ajungă la <b>ieșire</b> (E). Același program rulează pe toate hărțile, inclusiv pe 3 hărți ascunse la trimitere, deci nu poți scrie pașii „de mână”.</p>
<p>Ai la dispoziție obiectul <code>robot</code>:</p>
<table class="api"><tr><td><code>robot.move()</code></td><td>un pas înainte <span class="cost">1 acțiune</span></td></tr>
<tr><td><code>robot.turnLeft()</code> / <code>robot.turnRight()</code></td><td>rotire 90° <span class="cost">1 acțiune</span></td></tr>
<tr><td><code>robot.pickGem()</code></td><td>culege cristalul de sub robot <span class="cost">1 acțiune</span></td></tr>
<tr><td><code>robot.frontIsClear()</code>, <code>leftIsClear()</code>, <code>rightIsClear()</code></td><td><code>boolean</code>, gratuit</td></tr>
<tr><td><code>robot.onGem()</code>, <code>robot.atExit()</code></td><td><code>boolean</code>, gratuit</td></tr></table>
<p>Hărțile sunt coridoare fără ramificații. Dacă robotul intră în perete, încercarea eșuează. <b>Scorul</b> este numărul total de acțiuni pe toate hărțile: cu cât mai mic, cu atât mai bine.</p>`,
      `<p>The robot must <b>collect every crystal</b> and reach the <b>exit</b> (E). The same program runs on every map, including 3 hidden maps on submit, so you can't hard-code the steps.</p>
<p>You get a ready-made <code>robot</code> object:</p>
<table class="api"><tr><td><code>robot.move()</code></td><td>one step forward <span class="cost">1 action</span></td></tr>
<tr><td><code>robot.turnLeft()</code> / <code>robot.turnRight()</code></td><td>turn 90° <span class="cost">1 action</span></td></tr>
<tr><td><code>robot.pickGem()</code></td><td>pick up the crystal under the robot <span class="cost">1 action</span></td></tr>
<tr><td><code>robot.frontIsClear()</code>, <code>leftIsClear()</code>, <code>rightIsClear()</code></td><td><code>boolean</code>, free</td></tr>
<tr><td><code>robot.onGem()</code>, <code>robot.atExit()</code></td><td><code>boolean</code>, free</td></tr></table>
<p>Maps are corridors without branches. Walking into a wall fails the run. Your <b>score</b> is the total number of actions over all maps: lower is better.</p>`),
    starter: `public class Main {
    public static void main(String[] args) {
        // The robot walks forward while it can...
        while (robot.frontIsClear()) {
            robot.move();
        }
        // TODO: turn at corners, pick crystals with robot.pickGem()
        // and stop when robot.atExit() is true
    }
}
`,
    ref: `void main(){while(!robot.atExit()){if(robot.onGem())robot.pickGem();if(robot.frontIsClear())robot.move();else if(robot.leftIsClear())robot.turnLeft();else robot.turnRight();}}`,
    maps: ROBOT_MAPS, hidden: ROBOT_HIDDEN,
    metric: { kind: 'actions', label: L('acțiuni', 'actions') },
    bonus: [
      { league: 'silver', label: L('total ≤ 150 acțiuni', 'total ≤ 150 actions'), check: (x) => x.metric <= 150 },
      { league: 'gold', label: L('total = 121 acțiuni (optim)', 'total = 121 actions (optimal)'), check: (x) => x.metric <= 121 },
      { league: 'legend', label: L('optim și cod ≤ 180 caractere', 'optimal and code ≤ 180 characters'), check: (x) => x.metric <= 121 && x.size <= 180 },
    ],
    hints: [L('Gândește-te la o buclă <code>while (!robot.atExit())</code>: la fiecare pas decide ce face robotul.', 'Think of a loop <code>while (!robot.atExit())</code>: at each step decide what the robot does.'),
      L('Rotirea de 3 ori la stânga = o rotire la dreapta, dar costă de 3 ori mai mult. Verifică ambele părți.', 'Three left turns equal one right turn, but cost three times as much. Check both sides.')],
  });


  // ===== Ch 3 · Exercise 4: strings =====
  const NOW = ['Now', 'is', 'the', 'time', 'for', 'all', 'good', 'men', 'to', 'come', 'to', 'the', 'aid', 'of', 'their', 'country'];
  const NOW_SORTED = NOW.slice().sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  C.push({
    id: 'strings', ch: 3, kind: 'tests', icon: 'text',
    src: L('Cap. 3 · Exercițiul 4', 'Ch. 3 · Exercise 4'),
    title: L('Sortarea șirurilor', 'Sorting Strings'),
    blurb: L('compareTo(), join() și split() pe vectorul „Now is the time…”.', 'compareTo(), join() and split() on the "Now is the time…" array.'),
    statement: L(
      `<p>Exercițiul 4 din capitolul 3 folosește vectorul</p><pre>{"Now", "is", "the", "time", "for", "all", "good", "men",
 "to", "come", "to", "the", "aid", "of", "their", "country"}</pre><p>Scrie:</p><pre>static String[] sortWords(String[] arr)  // vector NOU, sortat cu compareTo(); arr rămâne neschimbat
static String joinWords(String[] arr)     // "Now,is,the,time,...,country"
static String[] splitWords(String str)    // drumul invers, din șirul cu virgule</pre><p><b>Regulă:</b> sortarea o scrii tu, cu <code>compareTo()</code> (fără <code>Arrays.sort</code>, <code>Collections.sort</code> sau <code>sorted()</code>). Observă unde ajunge <code>"Now"</code>: literele mari vin înaintea celor mici.</p>`,
      `<p>Exercise 4 of chapter 3 uses the array</p><pre>{"Now", "is", "the", "time", "for", "all", "good", "men",
 "to", "come", "to", "the", "aid", "of", "their", "country"}</pre><p>Write:</p><pre>static String[] sortWords(String[] arr)  // a NEW array, sorted with compareTo(); arr stays unchanged
static String joinWords(String[] arr)     // "Now,is,the,time,...,country"
static String[] splitWords(String str)    // the way back, from the comma-separated string</pre><p><b>Rule:</b> write the sorting yourself, with <code>compareTo()</code> (no <code>Arrays.sort</code>, <code>Collections.sort</code> or <code>sorted()</code>). Notice where <code>"Now"</code> ends up: uppercase letters come before lowercase ones.</p>`),
    starter: `import java.util.Arrays;

public class Main {
    static String arr[] = {"Now", "is", "the", "time", "for", "all", "good",
        "men", "to", "come", "to", "the", "aid", "of", "their", "country"};

    static String[] sortWords(String[] arr) {
        String[] sorted = arr.clone();
        // TODO: sort with compareTo()
        return sorted;
    }

    static String joinWords(String[] arr) {
        String str = "";
        for (String s : arr) {
            str = str + s; // TODO: commas
        }
        return str;
    }

    static String[] splitWords(String str) {
        return new String[0]; // TODO
    }

    public static void main(String[] args) {
        System.out.println(Arrays.toString(sortWords(arr)));
        System.out.println(joinWords(arr));
    }
}
`,
    ref: `public class Main{static String[] sortWords(String[] a){String[] s=a.clone();for(int i=0;i<s.length;i++)for(int j=i+1;j<s.length;j++)if(s[j].compareTo(s[i])<0){String t=s[i];s[i]=s[j];s[j]=t;}return s;}
static String joinWords(String[] a){return String.join(",",a);}
static String[] splitWords(String s){return s.isEmpty()?new String[0]:s.split(",");}}`,
    tests: [
      { name: L('Sortare', 'Sorting'), show: 'sortWords(arr)', want: '[' + NOW_SORTED.join(', ') + ']', run: (c) => eq(c.I.builtinStatic('Arrays', 'toString', [c.call('sortWords', c.strs(NOW))], { ln: 0 }), '[' + NOW_SORTED.join(', ') + ']') },
      { name: L('Concatenare', 'Joining'), show: 'joinWords(arr)', want: NOW.join(','), run: (c) => eq(c.call('joinWords', c.strs(NOW)), NOW.join(',')) },
      { name: L('Înapoi în vector', 'Back to an array'), show: 'splitWords("Now,is,the,...,country")', want: '[' + NOW.join(', ') + ']', run: (c) => eq(c.I.builtinStatic('Arrays', 'toString', [c.call('splitWords', NOW.join(','))], { ln: 0 }), '[' + NOW.join(', ') + ']') },
    ],
    validators: [
      { name: L('Vectorul original rămâne neschimbat', 'Original array unchanged'), run: (c) => { const a = c.strs(NOW); c.call('sortWords', a); return eq(a.a.join(','), NOW.join(',')); } },
      { name: L('Majuscule și minuscule', 'Upper and lower case'), run: (c) => eq(c.I.builtinStatic('Arrays', 'toString', [c.call('sortWords', c.strs(['banana', 'Apple', 'apple', 'Banana']))], { ln: 0 }), '[Apple, Banana, apple, banana]') },
      { name: L('Un singur cuvânt', 'A single word'), run: (c) => eq(`${c.call('joinWords', c.strs(['Java']))} ${c.call('splitWords', 'Java').a.length}`, 'Java 1') },
      { name: L('Vector gol', 'Empty array'), run: (c) => eq(`"${c.call('joinWords', c.strs([]))}" ${c.call('sortWords', c.strs([])).a.length}`, '"" 0') },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    gate: { label: L('sortare proprie cu compareTo() (fără Arrays.sort, Collections.sort, sort(), sorted())', 'your own sort with compareTo() (no Arrays.sort, Collections.sort, sort(), sorted())'), check: (x) => !/\b(Arrays\s*\.\s*sort|Collections\s*\.\s*sort|\.sort\s*\(|\.sorted\s*\(|TreeSet|TreeMap)/.test(codeOnly(x.code)) && /compareTo/.test(codeOnly(x.code)) },
    bonus: [
      { league: 'silver', label: L('joinWords folosește String.join()', 'joinWords uses String.join()'), check: (x) => /String\s*\.\s*join\s*\(/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('cod ≤ 520 caractere', 'code ≤ 520 characters'), check: (x) => x.size <= 520 },
      { league: 'legend', label: L('cod ≤ 360 caractere', 'code ≤ 360 characters'), check: (x) => x.size <= 360 },
    ],
    hints: [L('Sortarea prin selecție: pentru fiecare <code>i</code>, caută cel mai mic element de la <code>i</code> încolo și interschimbă-l cu <code>s[i]</code>.', 'Selection sort: for each <code>i</code>, find the smallest element from <code>i</code> on and swap it with <code>s[i]</code>.'),
      L('<code>a.compareTo(b) &lt; 0</code> înseamnă că <code>a</code> vine înaintea lui <code>b</code>.', '<code>a.compareTo(b) &lt; 0</code> means <code>a</code> comes before <code>b</code>.')],
  });

  // ===== Ch 4 · Exercises 3–5: Vehicle and Car =====
  C.push({
    id: 'vehicles', ch: 4, kind: 'tests', icon: 'car',
    src: L('Cap. 4 · Exercițiile 3–5', 'Ch. 4 · Exercises 3–5'),
    title: L('Vehicle și Car', 'Vehicle and Car'),
    blurb: L('Moștenire, constructori cu super și supraîncărcarea lui startEngine().', 'Inheritance, constructors with super and overloading startEngine().'),
    statement: L(
      `<p>Exercițiile 3–5 din capitolul 4. Clasa de bază <code>Vehicle</code> are <code>make</code>, <code>model</code>, <code>year</code>; clasa <code>Car</code> o extinde și adaugă <code>isConvertible</code>:</p><pre>Vehicle(String make, String model, int year)
Car(String make, String model, int year, boolean isConvertible)  // apelează super(...)

String getMake(), getModel()     int getYear()     boolean isConvertible()   // în Car
String startEngine()             // "Toyota Corolla: engine started"
String startEngine(boolean openRoof)   // supraîncărcată în Car: dacă mașina e decapotabilă
                                       // și openRoof e true: "Mazda MX-5: engine started, roof open"
String toString()                // Vehicle: "2025 Toyota Corolla"; Car adaugă " (convertible)" dacă e cazul</pre><p>Exemplele din carte: <code>new Car("Toyota", "Corolla", 2025)</code> și <code>new SportsCar("Porsche", "911", 2026, true)</code>.</p>`,
      `<p>Exercises 3–5 of chapter 4. The base class <code>Vehicle</code> has <code>make</code>, <code>model</code>, <code>year</code>; the class <code>Car</code> extends it and adds <code>isConvertible</code>:</p><pre>Vehicle(String make, String model, int year)
Car(String make, String model, int year, boolean isConvertible)  // calls super(...)

String getMake(), getModel()     int getYear()     boolean isConvertible()   // in Car
String startEngine()             // "Toyota Corolla: engine started"
String startEngine(boolean openRoof)   // overloaded in Car: if the car is a convertible
                                       // and openRoof is true: "Mazda MX-5: engine started, roof open"
String toString()                // Vehicle: "2025 Toyota Corolla"; Car adds " (convertible)" when it is one</pre><p>The book's examples: <code>new Car("Toyota", "Corolla", 2025)</code> and <code>new SportsCar("Porsche", "911", 2026, true)</code>.</p>`),
    starter: `class Vehicle {
    String make;
    String model;
    int year;

    Vehicle(String make, String model, int year) {
        this.make = make;
        this.model = model;
        this.year = year;
    }

    // TODO: getters, startEngine(), toString()
}

class Car extends Vehicle {
    boolean isConvertible;

    Car(String make, String model, int year, boolean isConvertible) {
        super(make, model, year);
        // TODO
    }

    // TODO: isConvertible(), startEngine(boolean openRoof), toString()
}

public class Main {
    public static void main(String[] args) {
        Car car = new Car("Toyota", "Corolla", 2025, false);
        System.out.println(car);
    }
}
`,
    ref: `class Vehicle{private final String make,model;private final int year;Vehicle(String m,String o,int y){make=m;model=o;year=y;}String getMake(){return make;}String getModel(){return model;}int getYear(){return year;}String startEngine(){return make+" "+model+": engine started";}public String toString(){return year+" "+make+" "+model;}}
class Car extends Vehicle{private final boolean convertible;Car(String m,String o,int y,boolean c){super(m,o,y);convertible=c;}boolean isConvertible(){return convertible;}String startEngine(boolean open){return startEngine()+(convertible&&open?", roof open":"");}public String toString(){return super.toString()+(convertible?" (convertible)":"");}}`,
    tests: [
      { name: L('Pornire motor', 'Engine start'), show: 'new Car("Toyota", "Corolla", 2025, false).startEngine()', want: 'Toyota Corolla: engine started', run: (c) => eq(c.inv(c.obj('Car', 'Toyota', 'Corolla', 2025, false), 'startEngine'), 'Toyota Corolla: engine started') },
      { name: L('Metodă supraîncărcată', 'Overloaded method'), show: 'new Car("Mazda", "MX-5", 2024, true).startEngine(true)', want: 'Mazda MX-5: engine started, roof open', run: (c) => eq(c.inv(c.obj('Car', 'Mazda', 'MX-5', 2024, true), 'startEngine', true), 'Mazda MX-5: engine started, roof open') },
      { name: L('toString', 'toString'), show: 'new Car("Porsche", "911", 2026, true).toString()', want: '2026 Porsche 911 (convertible)', run: (c) => eq(c.str(c.obj('Car', 'Porsche', '911', 2026, true)), '2026 Porsche 911 (convertible)') },
      { name: L('Atribute moștenite', 'Inherited attributes'), show: 'car.getMake(), getModel(), getYear()', want: 'Dacia, Logan, 2023', run: (c) => { const o = c.obj('Car', 'Dacia', 'Logan', 2023, false); return eq(`${c.inv(o, 'getMake')}, ${c.inv(o, 'getModel')}, ${c.inv(o, 'getYear')}`, 'Dacia, Logan, 2023'); } },
    ],
    validators: [
      { name: L('Acoperiș închis', 'Roof stays closed'), run: (c) => eq(`${c.inv(c.obj('Car', 'Mazda', 'MX-5', 2024, true), 'startEngine', false)} | ${c.inv(c.obj('Car', 'Dacia', 'Logan', 2023, false), 'startEngine', true)}`, 'Mazda MX-5: engine started | Dacia Logan: engine started') },
      { name: L('Vehicle simplu', 'A plain Vehicle'), run: (c) => { const v = c.obj('Vehicle', 'Ford', 'Transit', 2020); return eq(`${c.str(v)} | ${c.inv(v, 'startEngine')}`, '2020 Ford Transit | Ford Transit: engine started'); } },
      { name: L('Car este un Vehicle', 'A Car is a Vehicle'), run: (c) => { const o = c.obj('Car', 'A', 'B', 2000, false); return { pass: c.I.isInstance(o, 'Vehicle'), got: c.I.isInstance(o, 'Vehicle') ? 'Car extends Vehicle' : 'Car does not extend Vehicle', want: 'Car extends Vehicle' }; } },
      { name: L('isConvertible', 'isConvertible'), run: (c) => eq(`${c.inv(c.obj('Car', 'A', 'B', 2000, true), 'isConvertible')}`, 'true') },
    ],
    bonus: [
      { league: 'silver', label: L('toate câmpurile sunt private', 'all fields are private'), check: (x) => ['Vehicle', 'Car'].every(n => { const k = x.cls(n); return k && k.fields.length > 0 && k.fields.every(f => f.isPrivate); }) },
      { league: 'gold', label: L('Car nu redeclară make, model, year', 'Car does not redeclare make, model, year'), check: (x) => { const k = x.cls('Car'); return !!(k && !k.fields.some(f => ['make', 'model', 'year'].includes(f.n))); } },
      { league: 'legend', label: L('Car.toString() refolosește super.toString()', 'Car.toString() reuses super.toString()'), check: (x) => /super\s*\.\s*toString\s*\(/.test(codeOnly(x.code)) },
    ],
    hints: [L('Supraîncărcare: aceeași metodă, alți parametri. <code>startEngine(boolean)</code> poate apela <code>startEngine()</code>.', 'Overloading: same name, different parameters. <code>startEngine(boolean)</code> can call <code>startEngine()</code>.'),
      L('Dacă <code>make</code> devine <code>private</code> în <code>Vehicle</code>, <code>Car</code> îl citește prin <code>getMake()</code>.', 'Once <code>make</code> is <code>private</code> in <code>Vehicle</code>, <code>Car</code> reads it through <code>getMake()</code>.')],
  });

  // ===== Ch 4 · Laboratory 2: course manager with arrays =====
  const LAB2_STARTER = `class Professor {
    String firstName;
    String lastName;

    public Professor(String firstName, String lastName) {
        this.firstName = firstName;
        this.lastName = lastName;
    }

    @Override
    public String toString() {
        return "Professor{" + "firstName=" + firstName + ", lastName=" + lastName + '}';
    }
    // TODO Exercise 1: getFullName()
}

class Student {
    String firstName;
    String lastName;
    int groupNumber;

    public Student(String firstName, String lastName, int groupNumber) {
        this.firstName = firstName;
        this.lastName = lastName;
        this.groupNumber = groupNumber;
    }

    @Override
    public String toString() {
        return "Student{" + "firstName=" + firstName + ", lastName=" + lastName + ", groupNumber=" + groupNumber + '}';
    }
    // TODO Exercise 1: getFullName()
}

class Course {
    String name;
    String description;
    Professor teacher;
    Student[] students;

    public Course(String name, String description, Professor teacher, Student[] students) {
        this.name = name;
        this.description = description;
        this.teacher = teacher;
        this.students = students;
    }

    public void addStudent(Student student) {
        // Working with arrays, we need to insert by using an auxiliary array
        int newLength = students.length + 1;
        Student[] aux = new Student[newLength];
        int index = 0;
        for (Student s : students) {
            aux[index++] = s;
        }
        aux[index] = student;
        this.students = new Student[newLength];
        System.arraycopy(aux, 0, students, 0, newLength);
    }
}

class CourseManager {
    Course[] courses;

    public CourseManager() {
        courses = new Course[0];
    }

    public void addCourse(Course course) {
        int newLength = courses.length + 1;
        Course[] aux = new Course[newLength];
        int index = 0;
        for (Course c : courses) {
            aux[index++] = c;
        }
        aux[index] = course;
        this.courses = new Course[newLength];
        System.arraycopy(aux, 0, courses, 0, newLength);
    }

    // TODO Exercise 2: boolean enrollStudent(String courseName, Student student)
    // TODO Exercise 3: Student[] listStudentsInCourse(String courseName)
    // TODO: int totalStudents()
}

public class Main {
    public static void main(String[] args) {
        Student[] students = new Student[]{new Student("Andrei", "Negoita", 2231), new Student("Ion", "Mateescu", 4221)};
        Professor prof = new Professor("Anton", "Panaitescu");
        Course course = new Course("Material Resistance", "Calculations of reactions", prof, students);
        CourseManager courseManager = new CourseManager();
        courseManager.addCourse(course);
        System.out.println(courseManager.courses.length);
    }
}
`;
  const lab2Setup = (c) => {
    const st = arrOf('Student', [c.obj('Student', 'Andrei', 'Negoita', 2231), c.obj('Student', 'Ion', 'Mateescu', 4221)]);
    const course = c.obj('Course', 'Material Resistance', 'Calculations of reactions, effort diagrams', c.obj('Professor', 'Anton', 'Panaitescu'), st);
    const m = c.obj('CourseManager'); c.inv(m, 'addCourse', course);
    c.inv(m, 'addCourse', c.obj('Course', 'Introduction to Programming', 'Learn the basics of programming', c.obj('Professor', 'John', 'Doe'), arrOf('Student', [])));
    return m;
  };
  const fullNames = (c, arr) => arr && arr.a ? '[' + arr.a.map(s => c.inv(s, 'getFullName')).join(', ') + ']' : c.str(arr);
  C.push({
    id: 'lab2', ch: 4, kind: 'tests', icon: 'users',
    src: L('Laboratorul 2 · exercițiile 1–3', 'Laboratory 2 · exercises 1–3'),
    title: L('ManagerCursuri cu vectori', 'CourseManager with Arrays'),
    blurb: L('Clasele Course, Professor, Student din laborator: nume complet, înscriere, raport.', 'The lab\'s Course, Professor and Student classes: full names, enrolment, reports.'),
    statement: L(
      `<p>Codul de start este cel din Laboratorul 2 (clasele <code>Course</code>, <code>Professor</code>, <code>Student</code>, <code>CourseManager</code>, cu vectori). Adaugă:</p><pre>String getFullName()                                     // în Student și Professor: "Andrei Negoita"
boolean enrollStudent(String courseName, Student student) // în CourseManager; false dacă nu există cursul
Student[] listStudentsInCourse(String courseName)        // vector gol dacă nu există cursul
int totalStudents()                                      // studenții din toate cursurile</pre><p>Testele folosesc datele din laborator: cursul <i>Material Resistance</i>, profesorul Anton Panaitescu, studenții Andrei Negoita (2231) și Ion Mateescu (4221).</p><p class="note">Liga Legendă anticipează Laboratorul 3: <code>getFullName()</code> scrisă o singură dată, într-o clasă de bază comună.</p>`,
      `<p>The starter code is the one from Laboratory 2 (the classes <code>Course</code>, <code>Professor</code>, <code>Student</code>, <code>CourseManager</code>, with arrays). Add:</p><pre>String getFullName()                                     // in Student and Professor: "Andrei Negoita"
boolean enrollStudent(String courseName, Student student) // in CourseManager; false if there is no such course
Student[] listStudentsInCourse(String courseName)        // an empty array if there is no such course
int totalStudents()                                      // the students of all courses</pre><p>The tests use the lab's data: the course <i>Material Resistance</i>, professor Anton Panaitescu, students Andrei Negoita (2231) and Ion Mateescu (4221).</p><p class="note">The Legend league looks ahead to Laboratory 3: <code>getFullName()</code> written once, in a common base class.</p>`),
    starter: LAB2_STARTER,
    ref: `class Person{String firstName,lastName;Person(String f,String l){firstName=f;lastName=l;}String getFullName(){return firstName+" "+lastName;}}
class Professor extends Person{Professor(String f,String l){super(f,l);}}
class Student extends Person{int groupNumber;Student(String f,String l,int g){super(f,l);groupNumber=g;}}
class Course{String name,description;Professor teacher;Student[] students;Course(String n,String d,Professor t,Student[] s){name=n;description=d;teacher=t;students=s;}void addStudent(Student s){students=java.util.Arrays.copyOf(students,students.length+1);students[students.length-1]=s;}}
class CourseManager{Course[] courses=new Course[0];void addCourse(Course c){courses=java.util.Arrays.copyOf(courses,courses.length+1);courses[courses.length-1]=c;}
Course find(String n){for(Course c:courses)if(c.name.equals(n))return c;return null;}
boolean enrollStudent(String n,Student s){Course c=find(n);if(c==null)return false;c.addStudent(s);return true;}
Student[] listStudentsInCourse(String n){Course c=find(n);return c==null?new Student[0]:c.students;}
int totalStudents(){int t=0;for(Course c:courses)t+=c.students.length;return t;}}`,
    tests: [
      { name: L('Nume complet', 'Full name'), show: 'new Student("Andrei", "Negoita", 2231).getFullName()', want: 'Andrei Negoita', run: (c) => eq(c.inv(c.obj('Student', 'Andrei', 'Negoita', 2231), 'getFullName'), 'Andrei Negoita') },
      { name: L('Studenții cursului', 'Students in a course'), show: 'listStudentsInCourse("Material Resistance")', want: '[Andrei Negoita, Ion Mateescu]', run: (c) => eq(fullNames(c, c.inv(lab2Setup(c), 'listStudentsInCourse', 'Material Resistance')), '[Andrei Negoita, Ion Mateescu]') },
      { name: L('Înscriere', 'Enrolment'), show: 'enrollStudent("Introduction to Programming", Alice Johnson)', want: 'true, [Alice Johnson]', run: (c) => { const m = lab2Setup(c); const ok = c.inv(m, 'enrollStudent', 'Introduction to Programming', c.obj('Student', 'Alice', 'Johnson', 2231)); return eq(`${ok}, ${fullNames(c, c.inv(m, 'listStudentsInCourse', 'Introduction to Programming'))}`, 'true, [Alice Johnson]'); } },
      { name: L('Total studenți', 'Total students'), show: 'totalStudents()', want: '2', run: (c) => eq(c.inv(lab2Setup(c), 'totalStudents'), 2) },
    ],
    validators: [
      { name: L('Curs inexistent', 'Missing course'), run: (c) => { const m = lab2Setup(c); const ok = c.inv(m, 'enrollStudent', 'Chemistry', c.obj('Student', 'X', 'Y', 1)); const l = c.inv(m, 'listStudentsInCourse', 'Chemistry'); return eq(`${ok}, ${l && l.a ? l.a.length : c.str(l)}`, 'false, 0'); } },
      { name: L('Profesorul', 'The professor'), run: (c) => eq(c.inv(c.obj('Professor', 'Anton', 'Panaitescu'), 'getFullName'), 'Anton Panaitescu') },
      { name: L('Mai multe înscrieri', 'Several enrolments'), run: (c) => { const m = lab2Setup(c); ['Bob Smith', 'Carol Brown'].forEach(n => c.inv(m, 'enrollStudent', 'Introduction to Programming', c.obj('Student', n.split(' ')[0], n.split(' ')[1], 4221))); c.inv(m, 'enrollStudent', 'Material Resistance', c.obj('Student', 'Dan', 'Pop', 2231)); return eq(`${c.inv(m, 'totalStudents')}, ${fullNames(c, c.inv(m, 'listStudentsInCourse', 'Material Resistance'))}`, '5, [Andrei Negoita, Ion Mateescu, Dan Pop]'); } },
    ],
    bonus: [
      { league: 'silver', label: L('folosește System.arraycopy sau Arrays.copyOf la înscriere', 'uses System.arraycopy or Arrays.copyOf when enrolling'), check: (x) => /System\s*\.\s*arraycopy|Arrays\s*\.\s*copyOf/.test(codeOnly(x.code)) && !/\bArrayList\b|\bList\s*</.test(codeOnly(x.code)) },
      { league: 'gold', label: L('fără ArrayList: doar vectori, ca în laborator', 'no ArrayList: arrays only, as in the lab'), check: (x) => !/\bArrayList\b|\bLinkedList\b|\bList\s*</.test(codeOnly(x.code)) },
      { league: 'legend', label: L('getFullName() e scrisă o dată, într-o clasă de bază pentru Student și Professor', 'getFullName() is written once, in a base class of Student and Professor'), check: (x) => { const s = x.cls('Student'), p = x.cls('Professor'); return !!(s && p && s.superclass && s.superclass === p.superclass && s.superclass.name !== 'Object' && s.superclass.methods.has('getFullName') && !s.methods.has('getFullName') && !p.methods.has('getFullName')); } },
    ],
    hints: [L('Caută cursul după nume cu <code>c.name.equals(courseName)</code>, apoi refolosește <code>addStudent</code> din <code>Course</code>.', 'Find the course by name with <code>c.name.equals(courseName)</code>, then reuse <code>addStudent</code> from <code>Course</code>.'),
      L('Pentru Legendă: <code>class Person { String firstName, lastName; String getFullName() {...} }</code> și <code>Student extends Person</code>.', 'For Legend: <code>class Person { String firstName, lastName; String getFullName() {...} }</code> and <code>Student extends Person</code>.')],
  });

  // ===== Ch 5 · Abstract classes: the book's AbstractDemo =====
  const BOOK_PI = 3.1415926535897;
  const SHAPES_DEMO = [['Circle', [2]], ['Rectangle', [1, 3]], ['Rectangle', [4, 2]], ['Circle', [5]]];
  const bookArea = (k, p) => k === 'Circle' ? BOOK_PI * p[0] * p[0] : k === 'Square' ? p[0] * p[0] : p[0] * p[1];
  const shapeArr = (c, list) => arrOf('Shape', list.map(([k, p]) => c.obj(k, ...p.map(c.dbl))));
  const shapeLine = (c, o) => `${c.str(o.f.category)}, ${fmtNum(asNum(c.inv(o, 'area')))}, ${fmtNum(asNum(c.inv(o, 'perimeter')))}`;
  C.push({
    id: 'shapes', ch: 5, kind: 'tests', icon: 'shapes', visual: 'shapes',
    src: L('Cap. 5 · Clase abstracte (AbstractDemo)', 'Ch. 5 · Abstract classes (AbstractDemo)'),
    title: L('Fabrica de forme', 'The Shape Factory'),
    blurb: L('Shape, Circle și Rectangle din carte, plus un Square care nu repetă nimic.', 'The book\'s Shape, Circle and Rectangle, plus a Square that repeats nothing.'),
    statement: L(
      `<p>Codul de start este exemplul <code>AbstractDemo</code> din capitolul 5: clasa abstractă <code>Shape</code> (cu câmpul <code>category</code>), <code>Circle</code> cu constanta <code>PI = 3.1415926535897</code> și <code>Rectangle</code>. Completează:</p><pre>class Square extends ...       // Square(double side), category = "Square"
void ShowTypeOfShape()         // în Shape: afișează "Shape is of type: " + category
static double totalArea(Shape[] shapes)
static Shape largest(Shape[] shapes)   // aria cea mai mare; prima, la egalitate; null pentru vector gol</pre><p>Testul principal folosește vectorul din carte: <code>Circle(2.0)</code>, <code>Rectangle(1.0, 3.0)</code>, <code>Rectangle(4.0, 2.0)</code>, <code>Circle(5.0)</code>.</p><p class="note">Ligile superioare urmează regulile din carte: un pătrat este un dreptunghi, iar metoda concretă <code>ShowTypeOfShape()</code> stă o singură dată, în clasa abstractă.</p>`,
      `<p>The starter code is the <code>AbstractDemo</code> example from chapter 5: the abstract class <code>Shape</code> (with the <code>category</code> field), <code>Circle</code> with the constant <code>PI = 3.1415926535897</code>, and <code>Rectangle</code>. Add:</p><pre>class Square extends ...       // Square(double side), category = "Square"
void ShowTypeOfShape()         // in Shape: prints "Shape is of type: " + category
static double totalArea(Shape[] shapes)
static Shape largest(Shape[] shapes)   // the largest area; the first one on ties; null for an empty array</pre><p>The main test uses the book's array: <code>Circle(2.0)</code>, <code>Rectangle(1.0, 3.0)</code>, <code>Rectangle(4.0, 2.0)</code>, <code>Circle(5.0)</code>.</p><p class="note">Higher leagues follow the book's rules: a square is a rectangle, and the concrete method <code>ShowTypeOfShape()</code> lives once, in the abstract class.</p>`),
    starter: `abstract class Shape {
    public String category;
    public abstract double area();
    public abstract double perimeter(); // only signature, no body
    // TODO: public void ShowTypeOfShape()
}

class Circle extends Shape {
    public static final double PI = 3.1415926535897;
    protected double radius;
    public Circle(double r) {
        this.radius = r;
        category = "Circle";
    }
    public double getRadius() {
        return radius;
    }
    // overriding the abstract methods
    public double area() {
        return PI * radius * radius;
    }
    public double perimeter() {
        return 2 * PI * radius;
    }
}

class Rectangle extends Shape {
    protected double width, height;
    public Rectangle(double width, double height) {
        category = "Rectangle";
        this.width = width;
        this.height = height;
    }
    public double area() {
        return width * height;
    }
    public double perimeter() {
        return 2 * (width + height);
    }
}

// TODO: class Square

public class Main {
    static double totalArea(Shape[] shapes) {
        double totalArea = 0;
        // TODO
        return totalArea;
    }

    static Shape largest(Shape[] shapes) {
        return null; // TODO
    }

    public static void main(String args[]) {
        Shape[] shapes = new Shape[4];
        shapes[0] = new Circle(2.0);
        shapes[1] = new Rectangle(1.0, 3.0);
        shapes[2] = new Rectangle(4.0, 2.0);
        shapes[3] = new Circle(5.0);
        for (int i = 0; i < shapes.length; i++) {
            System.out.println("Category: " + shapes[i].category);
            System.out.println("Area: " + shapes[i].area());
        }
        System.out.println("Total area: " + totalArea(shapes));
    }
}
`,
    ref: `abstract class Shape{public String category;public abstract double area();public abstract double perimeter();public void ShowTypeOfShape(){System.out.println("Shape is of type: "+category);}}
class Circle extends Shape{public static final double PI=3.1415926535897;protected double radius;public Circle(double r){radius=r;category="Circle";}public double area(){return PI*radius*radius;}public double perimeter(){return 2*PI*radius;}}
class Rectangle extends Shape{protected double width,height;public Rectangle(double w,double h){category="Rectangle";width=w;height=h;}public double area(){return width*height;}public double perimeter(){return 2*(width+height);}}
class Square extends Rectangle{public Square(double s){super(s,s);category="Square";}}
public class Main{static double totalArea(Shape[] s){double t=0;for(Shape x:s)t+=x.area();return t;}
static Shape largest(Shape[] s){Shape b=null;for(Shape x:s)if(b==null||x.area()>b.area())b=x;return b;}}`,
    tests: [
      { name: L('Cercul din carte', 'The book\'s circle'), show: 'new Circle(2.0): category, area(), perimeter()', want: `Circle, ${fmtNum(BOOK_PI * 2 * 2)}, ${fmtNum(2 * BOOK_PI * 2)}`, run: (c) => { const o = c.obj('Circle', c.dbl(2)); const a = asNum(c.inv(o, 'area')); c.draw = [{ k: 'Circle', p: [2], area: a, ok: a === BOOK_PI * 2 * 2 }]; return eq(shapeLine(c, o), `Circle, ${fmtNum(BOOK_PI * 2 * 2)}, ${fmtNum(2 * BOOK_PI * 2)}`); } },
      { name: L('Dreptunghiul', 'The rectangle'), show: 'new Rectangle(1.0, 3.0): category, area(), perimeter()', want: 'Rectangle, 3.0, 8.0', run: (c) => { const o = c.obj('Rectangle', c.dbl(1), c.dbl(3)); const a = asNum(c.inv(o, 'area')); c.draw = [{ k: 'Rectangle', p: [1, 3], area: a, ok: a === 3 }]; return eq(shapeLine(c, o), 'Rectangle, 3.0, 8.0'); } },
      { name: L('Pătratul', 'The square'), show: 'new Square(4.0): category, area(), perimeter()', want: 'Square, 16.0, 16.0', run: (c) => { const o = c.obj('Square', c.dbl(4)); const a = asNum(c.inv(o, 'area')); c.draw = [{ k: 'Square', p: [4], area: a, ok: a === 16 }]; return eq(shapeLine(c, o), 'Square, 16.0, 16.0'); } },
      { name: L('AbstractDemo: aria totală', 'AbstractDemo: total area'), show: 'totalArea({Circle(2.0), Rectangle(1.0, 3.0), Rectangle(4.0, 2.0), Circle(5.0)})', want: fmtNum(SHAPES_DEMO.reduce((t, [k, p]) => t + bookArea(k, p), 0)), run: (c) => {
        const arr = shapeArr(c, SHAPES_DEMO);
        const t = asNum(c.call('totalArea', arr));
        c.draw = SHAPES_DEMO.map(([k, p], i) => ({ k, p, area: asNum(c.inv(arr.a[i], 'area')), ok: true }));
        return near(t, SHAPES_DEMO.reduce((s, [k, p]) => s + bookArea(k, p), 0), 1e-9);
      } },
    ],
    validators: [
      { name: L('ShowTypeOfShape()', 'ShowTypeOfShape()'), run: (c) => { c.inv(c.obj('Square', c.dbl(3)), 'ShowTypeOfShape'); c.inv(c.obj('Circle', c.dbl(1)), 'ShowTypeOfShape'); return eq(c.I.stdout().trimEnd(), 'Shape is of type: Square\nShape is of type: Circle'); } },
      { name: L('Cea mai mare formă', 'The largest shape'), run: (c) => { const arr = shapeArr(c, SHAPES_DEMO); const r = c.call('largest', arr); return { pass: r === arr.a[3], got: r ? c.str(r.f.category) + ' ' + fmtNum(asNum(c.inv(r, 'area'))) : 'null', want: 'Circle ' + fmtNum(bookArea('Circle', [5])) }; } },
      { name: L('Egalitate la arie', 'A tie on area'), run: (c) => { const arr = shapeArr(c, [['Rectangle', [2, 8]], ['Square', [4]]]); const r = c.call('largest', arr); return { pass: r === arr.a[0], got: r ? c.str(r.f.category) : 'null', want: 'Rectangle' }; } },
      { name: L('Vector gol', 'Empty array'), run: (c) => { const e = arrOf('Shape', []); const t = asNum(c.call('totalArea', e)); const r = c.call('largest', e); return eq(`${fmtNum(t)}, ${r === null ? 'null' : c.str(r)}`, '0.0, null'); } },
      { name: L('Polimorfism', 'Polymorphism'), run: (c) => { const o = c.obj('Square', c.dbl(3)); const ok = c.I.isInstance(o, 'Shape'); return { pass: ok, got: ok ? 'Square is a Shape' : 'Square is not a Shape', want: 'Square is a Shape' }; } },
    ],
    bonus: [
      { league: 'silver', label: L('Square extinde Rectangle', 'Square extends Rectangle'), check: (x) => { const k = x.cls('Square'); return !!(k && k.superclass && k.superclass.name === 'Rectangle'); } },
      { league: 'gold', label: L('Square nu rescrie area() / perimeter()', 'Square does not override area() / perimeter()'), check: (x) => { const k = x.cls('Square'); return !!(k && !k.methods.has('area') && !k.methods.has('perimeter')); } },
      { league: 'legend', label: L('ShowTypeOfShape() e scrisă doar în Shape', 'ShowTypeOfShape() is written only in Shape'), check: (x) => { const s = x.cls('Shape'); return !!(s && s.methods.has('ShowTypeOfShape') && ['Circle', 'Rectangle', 'Square'].every(n => { const k = x.cls(n); return k && !k.methods.has('ShowTypeOfShape'); })); } },
    ],
    hints: [L('Un pătrat este un dreptunghi cu laturi egale: <code>super(side, side); category = "Square";</code>', 'A square is a rectangle with equal sides: <code>super(side, side); category = "Square";</code>'),
      L('Prin variabila de tip <code>Shape</code> poți apela doar ce declară <code>Shape</code>: <code>area()</code>, <code>perimeter()</code>, <code>category</code>.', 'Through a <code>Shape</code> variable you can only use what <code>Shape</code> declares: <code>area()</code>, <code>perimeter()</code>, <code>category</code>.')],
  });

  // ===== Ch 5 · Exercises 2–5: IntStack / DynStack / IntQueue / DynQueue =====
  const pushAll = (c, o, items, m) => items.forEach(v => c.inv(o, m || 'push', v));
  const cellsOf = (s) => { const m = /^\[(.*)\]$/.exec(s || ''); return m ? (m[1] ? m[1].split(', ') : []) : null; };
  C.push({
    id: 'dynstack', ch: 5, kind: 'tests', icon: 'stack', visual: 'cells',
    src: L('Cap. 5 · Exercițiile 2–5', 'Ch. 5 · Exercises 2–5'),
    title: L('Stiva care crește', 'The Growing Stack'),
    blurb: L('Interfața IntStack din carte, o stivă dinamică și o coadă.', 'The book\'s IntStack interface, a dynamic stack and a queue.'),
    statement: L(
      `<p>Exercițiile 2–5 din capitolul 5. Interfața <code>IntStack</code> (cu metoda <code>default clear()</code>) este dată. Scrie:</p><pre>class DynStack implements IntStack   // private int[] values; private int top;
    DynStack(int size)               // capacitatea inițială; când se umple, vectorul crește
    void push(int item)
    int pop()                        // stivă goală: IllegalStateException("Stack is empty")
    String toString()                // de la bază spre vârf: "[2, 5, 3, 7, 6, 1]"

interface IntQueue                   // enqueue(int), dequeue(), default clear()
class DynQueue implements IntQueue
    DynQueue(int size)
    int dequeue()                    // coadă goală: IllegalStateException("Queue is empty")
    String toString()                // de la primul la ultimul: "[5, 3]"</pre><p>Testele pun în stivă vectorul din exercițiul 3: <code>{2, 5, 3, 7, 6, 1}</code>, pornind de la <code>new DynStack(2)</code>.</p>`,
      `<p>Exercises 2–5 of chapter 5. The <code>IntStack</code> interface (with the <code>default clear()</code> method) is given. Write:</p><pre>class DynStack implements IntStack   // private int[] values; private int top;
    DynStack(int size)               // the initial capacity; when it is full, the array grows
    void push(int item)
    int pop()                        // empty stack: IllegalStateException("Stack is empty")
    String toString()                // from bottom to top: "[2, 5, 3, 7, 6, 1]"

interface IntQueue                   // enqueue(int), dequeue(), default clear()
class DynQueue implements IntQueue
    DynQueue(int size)
    int dequeue()                    // empty queue: IllegalStateException("Queue is empty")
    String toString()                // from first to last: "[5, 3]"</pre><p>The tests push the array from exercise 3, <code>{2, 5, 3, 7, 6, 1}</code>, starting from <code>new DynStack(2)</code>.</p>`),
    starter: `interface IntStack {
    void push(int item); // store an item
    int pop(); // retrieve an item
    // Because clear( ) has a default, it need not be
    // implemented by a preexisting class that uses IntStack.
    default void clear() {
        System.out.println("clear() not implemented.");
    }
}

class DynStack implements IntStack {
    private int[] values;
    private int top;

    DynStack(int size) {
        values = new int[size];
        top = -1;
    }

    public void push(int item) {
        // TODO: if the stack is full, allocate a larger array
        values[++top] = item;
    }

    public int pop() {
        return values[top--]; // TODO: empty stack
    }

    // TODO: toString()
}

// TODO: interface IntQueue, class DynQueue

public class Main {
    public static void main(String[] args) {
        DynStack stack = new DynStack(2);
        int[] items = {2, 5, 3, 7, 6, 1};
        for (int item : items) {
            stack.push(item);
        }
        System.out.println(stack);
    }
}
`,
    ref: `interface IntStack{void push(int item);int pop();default void clear(){System.out.println("clear() not implemented.");}}
class DynStack implements IntStack{private int[] values;private int top=-1;DynStack(int n){values=new int[Math.max(1,n)];}
public void push(int x){if(top+1==values.length)values=java.util.Arrays.copyOf(values,values.length*2);values[++top]=x;}
public int pop(){if(top<0)throw new IllegalStateException("Stack is empty");return values[top--];}
public void clear(){top=-1;}
public String toString(){StringBuilder b=new StringBuilder("[");for(int i=0;i<=top;i++)b.append(i>0?", ":"").append(values[i]);return b.append("]").toString();}}
interface IntQueue{void enqueue(int item);int dequeue();default void clear(){System.out.println("clear() not implemented.");}}
class DynQueue implements IntQueue{private int[] q;private int head,count;DynQueue(int n){q=new int[Math.max(1,n)];}
public void enqueue(int x){if(count==q.length){int[] b=new int[q.length*2];for(int i=0;i<count;i++)b[i]=q[(head+i)%q.length];q=b;head=0;}q[(head+count++)%q.length]=x;}
public int dequeue(){if(count==0)throw new IllegalStateException("Queue is empty");int x=q[head];head=(head+1)%q.length;count--;return x;}
public String toString(){StringBuilder b=new StringBuilder("[");for(int i=0;i<count;i++)b.append(i>0?", ":"").append(q[(head+i)%q.length]);return b.append("]").toString();}}`,
    tests: [
      { name: L('Exercițiul 3–4: push și toString', 'Exercises 3–4: push and toString'), show: 'new DynStack(2), push 2, 5, 3, 7, 6, 1', want: '[2, 5, 3, 7, 6, 1]', run: (c) => { const s = c.obj('DynStack', 2); pushAll(c, s, [2, 5, 3, 7, 6, 1]); const r = c.str(s); c.cells = [['DynStack', cellsOf(r)]]; return eq(r, '[2, 5, 3, 7, 6, 1]'); } },
      { name: L('pop()', 'pop()'), show: 'după / after push 2, 5, 3, 7, 6, 1: pop(), pop(), toString()', want: '1, 6, [2, 5, 3, 7]', run: (c) => { const s = c.obj('DynStack', 2); pushAll(c, s, [2, 5, 3, 7, 6, 1]); const a = c.inv(s, 'pop'), b = c.inv(s, 'pop'); const r = c.str(s); c.cells = [['DynStack', cellsOf(r)], ['pop()', [String(a), String(b)]]]; return eq(`${a}, ${b}, ${r}`, '1, 6, [2, 5, 3, 7]'); } },
      { name: L('Exercițiul 5: coada', 'Exercise 5: the queue'), show: 'new DynQueue(2), enqueue 2, 5, 3, dequeue(), toString()', want: '2, [5, 3]', run: (c) => { const q = c.obj('DynQueue', 2); pushAll(c, q, [2, 5, 3], 'enqueue'); const a = c.inv(q, 'dequeue'); const r = c.str(q); c.cells = [['DynQueue', cellsOf(r)], ['dequeue()', [String(a)]]]; return eq(`${a}, ${r}`, '2, [5, 3]'); } },
    ],
    validators: [
      { name: L('Stivă goală', 'Empty stack'), run: (c) => { const s = c.obj('DynStack', 3); const ex = c.expectThrow(() => c.I.call(s, 'pop', []), 'IllegalStateException'); return eq('IllegalStateException: ' + ex.f.message, 'IllegalStateException: Stack is empty'); } },
      { name: L('Coadă goală', 'Empty queue'), run: (c) => { const q = c.obj('DynQueue', 3); c.inv(q, 'enqueue', 9); c.inv(q, 'dequeue'); const ex = c.expectThrow(() => c.I.call(q, 'dequeue', []), 'IllegalStateException'); return eq('IllegalStateException: ' + ex.f.message, 'IllegalStateException: Queue is empty'); } },
      { name: L('Coada crește', 'The queue grows'), run: (c) => { const q = c.obj('DynQueue', 1); pushAll(c, q, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'enqueue'); const out = [1, 2, 3].map(() => c.inv(q, 'dequeue')).join(' '); c.inv(q, 'enqueue', 11); return eq(`${out} ${c.str(q)}`, '1 2 3 [4, 5, 6, 7, 8, 9, 10, 11]'); } },
      { name: L('Push și pop amestecate', 'Mixed push and pop'), run: (c) => { const s = c.obj('DynStack', 1); c.inv(s, 'push', 1); c.inv(s, 'push', 2); c.inv(s, 'pop'); c.inv(s, 'push', 3); return eq(`${c.str(s)} ${c.str(c.obj('DynStack', 4))}`, '[1, 3] []'); } },
      { name: L('Interfețele', 'The interfaces'), run: (c) => { const ok = c.I.isInstance(c.obj('DynStack', 2), 'IntStack') && c.I.isInstance(c.obj('DynQueue', 2), 'IntQueue'); return { pass: ok, got: ok ? 'DynStack is an IntStack, DynQueue is an IntQueue' : 'missing implements', want: 'DynStack is an IntStack, DynQueue is an IntQueue' }; } },
    ],
    bonus: [
      { league: 'silver', label: L('IntQueue are o metodă default clear()', 'IntQueue has a default clear() method'), check: (x) => { const k = x.cls('IntQueue'); const m = k && k.methods.get('clear'); return !!(k && k.kind === 'interface' && m && m.some(f => f.isDefault)); } },
      { league: 'gold', label: L('DynStack rescrie clear() și golește stiva', 'DynStack overrides clear() and empties the stack'), check: (x) => x.extra.cleared === '[]' && x.extra.clearOut === '' },
      { league: 'legend', label: L('dequeue() în timp constant (vector circular, fără mutarea elementelor)', 'dequeue() in constant time (a circular array, no shifting)'), check: (x) => typeof x.extra.dqSteps === 'number' && x.extra.dqSteps < 40 * 400 },
    ],
    probe: (c, extra) => {
      const I = c.I;
      const s = I.guard(() => { const o = I.newObject('DynStack', [4]); [1, 2, 3].forEach(v => I.call(o, 'push', [v])); const before = I.stdout(); I.call(o, 'clear', []); extra.clearOut = I.stdout().slice(before.length); return I.toStr(o); });
      extra.cleared = s.ok ? s.value : null;
      const q = I.guard(() => { const o = I.newObject('DynQueue', [512]); for (let i = 0; i < 400; i++) I.call(o, 'enqueue', [i]); const st = I.steps; for (let i = 0; i < 400; i++) I.call(o, 'dequeue', []); return I.steps - st; });
      extra.dqSteps = q.ok ? q.value : null;
    },
    hints: [L('Când <code>top + 1 == values.length</code>, copiază elementele într-un vector de două ori mai mare (<code>Arrays.copyOf</code>).', 'When <code>top + 1 == values.length</code>, copy the elements into an array twice as large (<code>Arrays.copyOf</code>).'),
      L('Coada circulară: ține <code>head</code> și <code>count</code>; următoarea poziție liberă este <code>(head + count) % q.length</code>.', 'A circular queue: keep <code>head</code> and <code>count</code>; the next free slot is <code>(head + count) % q.length</code>.')],
  });

  // ===== Ch 6 · Exercises 1–6: word frequencies =====
  const LOREM = "Until recently, the prevailing view assumed lorem ipsum was born as a nonsense text. It's not Latin, though it looks like it, and it actually says nothing. Its words loosely approximate the frequency with which letters occur in English, which is why at a glance it looks pretty real.";
  const jsWords = (t) => t.toLowerCase().split(/[^a-z']+/).filter(Boolean);
  const jsFreq = (w) => { const f = new Map(); w.forEach(x => f.set(x, (f.get(x) || 0) + 1)); return f; };
  const cmpStr = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const jsByFreq = (f) => [...f].sort((a, b) => b[1] - a[1] || cmpStr(a[0], b[0])).map(([k, v]) => k + '=' + v);
  const jsReverse = (f) => [...f].sort((a, b) => cmpStr(b[0], a[0])).map(([k, v]) => k + '=' + v);
  const listStr = (a) => '[' + a.join(', ') + ']';
  const freqMap = (c, text) => { const m = new M.JMap('TreeMap'); for (const [k, v] of jsFreq(jsWords(text))) m.put(c.I, k, v); return m; };
  const SHORT_TEXT = 'To be, or not to be: that is the question.';
  C.push({
    id: 'words', ch: 6, kind: 'tests', icon: 'table', visual: 'catalog',
    src: L('Cap. 6 · Exercițiile 1–6', 'Ch. 6 · Exercises 1–6'),
    title: L('Frecvența cuvintelor', 'Word Frequencies'),
    blurb: L('Textul „lorem ipsum” din carte: List, Map, Set și sortări.', 'The book\'s "lorem ipsum" text: List, Map, Set and sorting.'),
    statement: L(
      `<p>Exercițiile 1–6 de la finalul capitolului 6 folosesc textul:</p><blockquote>${LOREM}</blockquote><p>Scrie:</p><pre>static List&lt;String&gt; words(String text)                    // cuvintele, cu litere mici, în ordine
static Map&lt;String, Integer&gt; frequencies(List&lt;String&gt; words)  // Ex. 1: cuvânt → apariții
static List&lt;String&gt; reverseAlphabetical(Map&lt;String, Integer&gt; f) // Ex. 2: "words=1", "with=1", ...
static List&lt;String&gt; byFrequency(Map&lt;String, Integer&gt; f)     // Ex. 3: "it=4", "a=2", ...; la egalitate, alfabetic
static List&lt;Integer&gt; positions(List&lt;String&gt; words, String w) // Ex. 5: pozițiile lui w în listă</pre><p>Un cuvânt este o secvență de litere și apostrofuri: <code>text.toLowerCase().split("[^a-z']+")</code>, fără elementele goale. Astfel <code>It's</code> devine <code>it's</code>, iar <code>positions(words, "which")</code> dă <code>[34, 39]</code>.</p>`,
      `<p>Exercises 1–6 at the end of chapter 6 use the text:</p><blockquote>${LOREM}</blockquote><p>Write:</p><pre>static List&lt;String&gt; words(String text)                    // the words, lowercase, in order
static Map&lt;String, Integer&gt; frequencies(List&lt;String&gt; words)  // Ex. 1: word → occurrences
static List&lt;String&gt; reverseAlphabetical(Map&lt;String, Integer&gt; f) // Ex. 2: "words=1", "with=1", ...
static List&lt;String&gt; byFrequency(Map&lt;String, Integer&gt; f)     // Ex. 3: "it=4", "a=2", ...; alphabetical on ties
static List&lt;Integer&gt; positions(List&lt;String&gt; words, String w) // Ex. 5: the positions of w in the list</pre><p>A word is a run of letters and apostrophes: <code>text.toLowerCase().split("[^a-z']+")</code>, without the empty elements. So <code>It's</code> becomes <code>it's</code>, and <code>positions(words, "which")</code> gives <code>[34, 39]</code>.</p>`),
    starter: `import java.util.*;

public class Main {
    static String text = "Until recently, the prevailing view assumed lorem ipsum was born as a nonsense text. "
        + "It's not Latin, though it looks like it, and it actually says nothing. "
        + "Its words loosely approximate the frequency with which letters occur in English, "
        + "which is why at a glance it looks pretty real.";

    static List<String> words(String text) {
        List<String> result = new ArrayList<>();
        for (String w : text.toLowerCase().split("[^a-z']+")) {
            result.add(w); // TODO: skip empty strings
        }
        return result;
    }

    static Map<String, Integer> frequencies(List<String> words) {
        Map<String, Integer> freq = new HashMap<>();
        // TODO
        return freq;
    }

    static List<String> reverseAlphabetical(Map<String, Integer> freq) {
        return new ArrayList<>(); // TODO
    }

    static List<String> byFrequency(Map<String, Integer> freq) {
        return new ArrayList<>(); // TODO
    }

    static List<Integer> positions(List<String> words, String word) {
        return new ArrayList<>(); // TODO
    }

    public static void main(String[] args) {
        List<String> w = words(text);
        System.out.println(w.size() + " words");
        System.out.println(byFrequency(frequencies(w)));
    }
}
`,
    ref: `import java.util.*;public class Main{
static List<String> words(String t){List<String> r=new ArrayList<>();for(String w:t.toLowerCase().split("[^a-z']+"))if(!w.isEmpty())r.add(w);return r;}
static Map<String,Integer> frequencies(List<String> w){Map<String,Integer> f=new TreeMap<>();for(String x:w)f.merge(x,1,Integer::sum);return f;}
static List<String> reverseAlphabetical(Map<String,Integer> f){List<String> r=new ArrayList<>();new TreeMap<>(f).descendingMap().forEach((k,v)->r.add(k+"="+v));return r;}
static List<String> byFrequency(Map<String,Integer> f){List<Map.Entry<String,Integer>> e=new ArrayList<>(f.entrySet());e.sort(Map.Entry.<String,Integer>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()));List<String> r=new ArrayList<>();for(var x:e)r.add(x.getKey()+"="+x.getValue());return r;}
static List<Integer> positions(List<String> w,String s){List<Integer> r=new ArrayList<>();for(int i=0;i<w.size();i++)if(w.get(i).equals(s))r.add(i);return r;}}`,
    tests: [
      { name: L('Cuvintele textului', 'The words of the text'), show: 'words(text): size, first 5', want: `${jsWords(LOREM).length}, ${listStr(jsWords(LOREM).slice(0, 5))}`, run: (c) => { const l = c.call('words', LOREM); return eq(`${l.a.length}, ${listStr(l.a.slice(0, 5).map(c.str))}`, `${jsWords(LOREM).length}, ${listStr(jsWords(LOREM).slice(0, 5))}`); } },
      { name: L('Ex. 1: frecvențe', 'Ex. 1: frequencies'), show: 'frequencies(words(text)) (sorted entries)', want: listStr([...jsFreq(jsWords(LOREM))].map(([k, v]) => k + '=' + v).sort()), run: (c) => { const m = c.call('frequencies', c.list(jsWords(LOREM))); c.bars = jsByFreq(jsFreq(jsWords(LOREM))).slice(0, 8).map(s => { const [k] = s.split('='); const v = m && m.find ? m.find(c.I, k) : null; return [k, v ? asNum(v.v) : 0]; }); return eq(listStr((mapEntries(c.I, m) || [c.str(m)]).sort()), listStr([...jsFreq(jsWords(LOREM))].map(([k, v]) => k + '=' + v).sort())); } },
      { name: L('Ex. 2: invers alfabetic', 'Ex. 2: reverse alphabetical'), show: 'reverseAlphabetical(freq)', want: listStr(jsReverse(jsFreq(jsWords(LOREM)))), run: (c) => eq(c.str(c.call('reverseAlphabetical', freqMap(c, LOREM))), listStr(jsReverse(jsFreq(jsWords(LOREM))))) },
      { name: L('Ex. 3: după frecvență', 'Ex. 3: by frequency'), show: 'byFrequency(freq)', want: listStr(jsByFreq(jsFreq(jsWords(LOREM)))), run: (c) => { const r = c.call('byFrequency', freqMap(c, LOREM)); c.bars = (r && r.a ? r.a : []).slice(0, 8).map(s => { const p = String(s).split('='); return [p[0], +p[1] || 0]; }); return eq(c.str(r), listStr(jsByFreq(jsFreq(jsWords(LOREM))))); } },
      { name: L('Ex. 5: căutare', 'Ex. 5: search'), show: 'positions(words(text), "which")', want: '[34, 39]', run: (c) => eq(c.str(c.call('positions', c.list(jsWords(LOREM)), 'which')), '[34, 39]') },
    ],
    validators: [
      { name: L('Alt text', 'Another text'), run: (c) => { const l = c.call('words', SHORT_TEXT); return eq(c.str(c.call('byFrequency', c.call('frequencies', l))), listStr(jsByFreq(jsFreq(jsWords(SHORT_TEXT))))); } },
      { name: L('Punctuație la început', 'Leading punctuation'), run: (c) => eq(c.str(c.call('words', '"Java," she said -- "is fun!"')), '[java, she, said, is, fun]') },
      { name: L('Cuvânt absent', 'A missing word'), run: (c) => eq(c.str(c.call('positions', c.list(jsWords(LOREM)), 'python')), '[]') },
      { name: L('Text gol', 'Empty text'), run: (c) => { const l = c.call('words', ''); return eq(`${c.str(l)} ${c.str(c.call('byFrequency', c.call('frequencies', l)))}`, '[] []'); } },
      { name: L('Invers alfabetic, text scurt', 'Reverse alphabetical, short text'), run: (c) => eq(c.str(c.call('reverseAlphabetical', freqMap(c, SHORT_TEXT))), listStr(jsReverse(jsFreq(jsWords(SHORT_TEXT))))) },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    bonus: [
      { league: 'silver', label: L('numără cu merge() sau getOrDefault()', 'counts with merge() or getOrDefault()'), check: (x) => /\.\s*(merge|getOrDefault)\s*\(/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('sortează cu un Comparator (comparing / comparingByValue / thenComparing)', 'sorts with a Comparator (comparing / comparingByValue / thenComparing)'), check: (x) => /\b(comparing\w*|thenComparing\w*|reverseOrder)\s*\(/.test(codeOnly(x.code)) },
      { league: 'legend', label: L('cod ≤ 950 caractere', 'code ≤ 950 characters'), check: (x) => x.size <= 950 },
    ],
    hints: [L('<code>freq.merge(w, 1, Integer::sum)</code> adaugă 1 la valoarea existentă sau pune 1.', '<code>freq.merge(w, 1, Integer::sum)</code> adds 1 to the current value or stores 1.'),
      L('<code>Map.Entry.&lt;String, Integer&gt;comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey())</code>', '<code>Map.Entry.&lt;String, Integer&gt;comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey())</code>'),
      L('Un <code>TreeMap</code> ține cheile sortate; <code>descendingMap()</code> le dă în ordine inversă.', 'A <code>TreeMap</code> keeps its keys sorted; <code>descendingMap()</code> gives them in reverse order.')],
  });

  // ===== Ch 6 · Exercises 7–9: generics =====
  const BOUNDED = /<\s*T\s+extends\s+Comparable\s*<\s*(\?\s*super\s+)?T\s*>\s*>/g;
  C.push({
    id: 'generics', ch: 6, kind: 'tests', icon: 'pair',
    src: L('Cap. 6 · Exercițiile 7–9', 'Ch. 6 · Exercises 7–9'),
    title: L('Pair, Searcher și minmax', 'Pair, Searcher and minmax'),
    blurb: L('Clase și metode generice: același cod pentru Integer, String sau orice Comparable.', 'Generic classes and methods: one piece of code for Integer, String or any Comparable.'),
    statement: L(
      `<p>Exercițiile 7–9 din capitolul 6. Pornind de la clasa <code>Pair&lt;T, S&gt;</code> din carte, scrie:</p><pre>class Searcher        // Ex. 7: static &lt;T extends Comparable&lt;T&gt;&gt; int search(T[] array, T key)
                      // poziția primului element egal cu key (compareTo == 0), altfel -1;
                      // pentru array sau key null întoarce tot -1 (fără excepții)
class Pair&lt;T&gt;         // Ex. 8: ambii membri au același tip
    Pair(T first, T second), T getFirst(), T getSecond()
    void swap()       // interschimbă membrii
    String toString() // "(first, second)"
record PairRecord&lt;T&gt;(T first, T second)   // bonusul din Ex. 8: swap() întoarce o pereche NOUĂ
class PairUtil        // Ex. 9: static &lt;T extends Comparable&lt;T&gt;&gt; Pair&lt;T&gt; minmax(T[] a)
                      // Pair(minim, maxim); IllegalArgumentException pentru vector gol</pre>`,
      `<p>Exercises 7–9 of chapter 6. Starting from the book's <code>Pair&lt;T, S&gt;</code> class, write:</p><pre>class Searcher        // Ex. 7: static &lt;T extends Comparable&lt;T&gt;&gt; int search(T[] array, T key)
                      // the position of the first element equal to key (compareTo == 0), otherwise -1;
                      // a null array or key also gives -1 (no exceptions)
class Pair&lt;T&gt;         // Ex. 8: both members have the same type
    Pair(T first, T second), T getFirst(), T getSecond()
    void swap()       // swaps the members
    String toString() // "(first, second)"
record PairRecord&lt;T&gt;(T first, T second)   // the bonus of Ex. 8: swap() returns a NEW pair
class PairUtil        // Ex. 9: static &lt;T extends Comparable&lt;T&gt;&gt; Pair&lt;T&gt; minmax(T[] a)
                      // Pair(minimum, maximum); IllegalArgumentException for an empty array</pre>`),
    starter: `public class Main {
    public static void main(String[] args) {
        Pair<String, String> p = new Pair<>("Ana", "Ion");
        System.out.println(p.getFirst() + " " + p.getSecond());
        // after your changes, try:
        // p.swap();
        // Integer[] numbers = {5, 3, 9, 1};
        // System.out.println(PairUtil.minmax(numbers));
        // System.out.println(Searcher.search(numbers, 9));
    }
}

// TODO Exercise 8: both members of the same type, plus swap()
class Pair<T, S> {
    public Pair(T firstElement, S secondElement) {
        first = firstElement;
        second = secondElement;
    }
    public T getFirst() { return first; }
    public S getSecond() { return second; }
    private T first;
    private S second;
}

// TODO: record PairRecord<T>

class PairUtil {
    // TODO Exercise 9: minmax
}

class Searcher {
    // TODO Exercise 7: search
}
`,
    ref: `class Pair<T>{private T first,second;Pair(T a,T b){first=a;second=b;}T getFirst(){return first;}T getSecond(){return second;}void swap(){T t=first;first=second;second=t;}public String toString(){return "("+first+", "+second+")";}}
record PairRecord<T>(T first,T second){PairRecord<T> swap(){return new PairRecord<>(second,first);}}
class PairUtil{static <T extends Comparable<T>> Pair<T> minmax(T[] a){if(a.length==0)throw new IllegalArgumentException("empty array");T lo=a[0],hi=a[0];for(T x:a){if(x.compareTo(lo)<0)lo=x;if(x.compareTo(hi)>0)hi=x;}return new Pair<>(lo,hi);}}
class Searcher{static <T extends Comparable<T>> int search(T[] a,T k){if(a==null||k==null)return -1;for(int i=0;i<a.length;i++)if(a[i]!=null&&a[i].compareTo(k)==0)return i;return -1;}}`,
    tests: [
      { name: L('Ex. 8: swap()', 'Ex. 8: swap()'), show: 'new Pair<>("Ana", "Ion").swap()', want: '(Ion, Ana), Ion', run: (c) => { const p = c.obj('Pair', 'Ana', 'Ion'); c.inv(p, 'swap'); return eq(`${c.str(p)}, ${c.inv(p, 'getFirst')}`, '(Ion, Ana), Ion'); } },
      { name: L('Ex. 9: minmax', 'Ex. 9: minmax'), show: 'PairUtil.minmax(new Integer[]{5, 3, 9, 1})', want: '(1, 9)', run: (c) => eq(c.str(c.call('minmax', arrOf('Integer', [5, 3, 9, 1]))), '(1, 9)') },
      { name: L('Ex. 7: căutare', 'Ex. 7: search'), show: 'Searcher.search(new String[]{"Now", "is", "the", "time"}, "the")', want: '2', run: (c) => eq(c.call('search', c.strs(['Now', 'is', 'the', 'time']), 'the'), 2) },
      { name: L('Perechea imuabilă', 'The immutable pair'), show: 'new PairRecord<>(1, 2).swap()', want: 'PairRecord[first=2, second=1]', run: (c) => eq(c.str(c.inv(c.obj('PairRecord', 1, 2), 'swap')), 'PairRecord[first=2, second=1]') },
    ],
    validators: [
      { name: L('minmax pe șiruri', 'minmax on strings'), run: (c) => eq(c.str(c.call('minmax', c.strs(['Vasile', 'Radu', 'Mircea', 'Ion', 'Andrei']))), '(Andrei, Vasile)') },
      { name: L('Vector gol', 'Empty array'), run: (c) => { c.expectThrow(() => c.I.callByName('minmax', [arrOf('Integer', [])]), 'IllegalArgumentException'); return { pass: true, got: 'IllegalArgumentException', want: 'IllegalArgumentException' }; } },
      { name: L('Element absent și null', 'Missing element and null'), run: (c) => eq(`${c.call('search', arrOf('Integer', [4, 8, 15]), 16)} ${c.call('search', null, 3)} ${c.call('search', arrOf('Integer', [4]), null)}`, '-1 -1 -1') },
      { name: L('Prima apariție', 'First occurrence'), run: (c) => eq(c.call('search', arrOf('Integer', [7, 3, 7]), 7), 0) },
      { name: L('Recordul nu se schimbă', 'The record does not change'), run: (c) => { const p = c.obj('PairRecord', 'a', 'b'); const q = c.inv(p, 'swap'); return eq(`${c.str(p)} ${c.str(q)}`, 'PairRecord[first=a, second=b] PairRecord[first=b, second=a]'); } },
      { name: L('Un singur element', 'A single element'), run: (c) => eq(c.str(c.call('minmax', arrOf('Integer', [42]))), '(42, 42)') },
    ],
    bonus: [
      { league: 'silver', label: L('câmpurile lui Pair sunt private', 'the fields of Pair are private'), check: (x) => { const k = x.cls('Pair'); return !!(k && k.fields.length === 2 && k.fields.every(f => f.isPrivate)); } },
      { league: 'gold', label: L('PairRecord este un record', 'PairRecord is a record'), check: (x) => { const k = x.cls('PairRecord'); return !!(k && k.kind === 'record'); } },
      { league: 'legend', label: L('search și minmax au tipul mărginit <T extends Comparable<T>>', 'search and minmax use the bounded type <T extends Comparable<T>>'), check: (x) => (codeOnly(x.code).match(BOUNDED) || []).length >= 2 },
    ],
    hints: [L('O metodă generică își declară tipul înaintea tipului întors: <code>static &lt;T extends Comparable&lt;T&gt;&gt; int search(...)</code>.', 'A generic method declares its type before the return type: <code>static &lt;T extends Comparable&lt;T&gt;&gt; int search(...)</code>.'),
      L('Recordul: <code>record PairRecord&lt;T&gt;(T first, T second) { PairRecord&lt;T&gt; swap() { return new PairRecord&lt;&gt;(second, first); } }</code>', 'The record: <code>record PairRecord&lt;T&gt;(T first, T second) { PairRecord&lt;T&gt; swap() { return new PairRecord&lt;&gt;(second, first); } }</code>')],
  });

  // ===== Ch 7 · Exceptions: InvalidGradeException =====
  const gradeThrow = (c, input) => { const ex = c.expectThrow(() => c.I.callByName('parseGrade', [input]), 'InvalidGradeException'); return 'InvalidGradeException: ' + ex.f.message; };
  C.push({
    id: 'exceptions', ch: 7, kind: 'tests', icon: 'shield',
    src: L('Cap. 7 · Excepții (InvalidGradeException)', 'Ch. 7 · Exceptions (InvalidGradeException)'),
    title: L('Notele greșite', 'The Wrong Grades'),
    blurb: L('Excepția InvalidGradeException din carte: throw, throws, try/catch și cauza.', 'The book\'s InvalidGradeException: throw, throws, try/catch and the cause.'),
    statement: L(
      `<p>Capitolul 7 definește excepția verificată <code>InvalidGradeException(String message, Throwable cause)</code> și o aruncă atunci când <code>Integer.parseInt</code> eșuează. Folosind-o, scrie:</p><pre>static int parseGrade(String input) throws InvalidGradeException
    // elimină spațiile (trim)
    // nu e număr (sau null): "Grade is not a number: " + input, cu NumberFormatException drept cauză
    // nu e între 1 și 10:    "Grade out of range: " + input
static double average(String[] grades)   // media notelor valide; 0.0 dacă nu e niciuna
static String report(String[] grades)    // "3 valid, 1 invalid"</pre><p>Notele greșite nu opresc programul: <code>average</code> și <code>report</code> le prind și merg mai departe (strategia „recuperează și continuă” din carte).</p>`,
      `<p>Chapter 7 defines the checked exception <code>InvalidGradeException(String message, Throwable cause)</code> and throws it when <code>Integer.parseInt</code> fails. Using it, write:</p><pre>static int parseGrade(String input) throws InvalidGradeException
    // trims the spaces
    // not a number (or null): "Grade is not a number: " + input, with the NumberFormatException as cause
    // not between 1 and 10:   "Grade out of range: " + input
static double average(String[] grades)   // the average of the valid grades; 0.0 if there are none
static String report(String[] grades)    // "3 valid, 1 invalid"</pre><p>Wrong grades do not stop the program: <code>average</code> and <code>report</code> catch them and carry on (the book's "recover and continue" strategy).</p>`),
    starter: `class InvalidGradeException extends Exception {
    public InvalidGradeException(String message, Throwable cause) {
        super(message, cause);
    }
}

public class Main {
    static int parseGrade(String input) throws InvalidGradeException {
        try {
            int grade = Integer.parseInt(input);
            return grade; // TODO: trim, range 1..10
        } catch (NumberFormatException e) {
            throw new InvalidGradeException("Grade is not a number: " + input, e);
        }
    }

    static double average(String[] grades) {
        return 0; // TODO
    }

    static String report(String[] grades) {
        return ""; // TODO
    }

    public static void main(String[] args) {
        try {
            System.out.println(parseGrade("7"));
            System.out.println(parseGrade("seven"));
        } catch (InvalidGradeException e) {
            System.out.println(e.getMessage());
        }
    }
}
`,
    ref: `class InvalidGradeException extends Exception{public InvalidGradeException(String m,Throwable c){super(m,c);}}
public class Main{
static int parseGrade(String in)throws InvalidGradeException{if(in==null)throw new InvalidGradeException("Grade is not a number: null",null);int g;try{g=Integer.parseInt(in.trim());}catch(NumberFormatException e){throw new InvalidGradeException("Grade is not a number: "+in,e);}if(g<1||g>10)throw new InvalidGradeException("Grade out of range: "+in,null);return g;}
static double average(String[] a){int s=0,n=0;for(String x:a){try{s+=parseGrade(x);n++;}catch(InvalidGradeException e){}}return n==0?0:(double)s/n;}
static String report(String[] a){int n=0;for(String x:a){try{parseGrade(x);n++;}catch(InvalidGradeException e){}}return n+" valid, "+(a.length-n)+" invalid";}}`,
    tests: [
      { name: L('Notă validă', 'A valid grade'), show: 'parseGrade(" 10 ")', want: '10', run: (c) => eq(c.call('parseGrade', ' 10 '), 10) },
      { name: L('Nu e număr', 'Not a number'), show: 'parseGrade("seven")', want: 'InvalidGradeException: Grade is not a number: seven', run: (c) => eq(gradeThrow(c, 'seven'), 'InvalidGradeException: Grade is not a number: seven') },
      { name: L('În afara intervalului', 'Out of range'), show: 'parseGrade("11")', want: 'InvalidGradeException: Grade out of range: 11', run: (c) => eq(gradeThrow(c, '11'), 'InvalidGradeException: Grade out of range: 11') },
      { name: L('Media', 'The average'), show: 'average({"10", "x", "8"})', want: '9.0', run: (c) => near(asNum(c.call('average', c.strs(['10', 'x', '8']))), 9.0) },
    ],
    validators: [
      { name: L('null', 'null'), run: (c) => eq(gradeThrow(c, null), 'InvalidGradeException: Grade is not a number: null') },
      { name: L('Zero', 'Zero'), run: (c) => eq(gradeThrow(c, '0'), 'InvalidGradeException: Grade out of range: 0') },
      { name: L('Zecimale', 'Decimals'), run: (c) => eq(gradeThrow(c, '9.5'), 'InvalidGradeException: Grade is not a number: 9.5') },
      { name: L('Media fără note valide', 'Average with no valid grades'), run: (c) => near(asNum(c.call('average', c.strs(['-', 'zece']))), 0) },
      { name: L('Raport', 'Report'), run: (c) => eq(c.call('report', c.strs(['5', 'five', '0', ' 7'])), '2 valid, 2 invalid') },
    ],
    bonus: [
      { league: 'silver', label: L('pentru "abc", getCause() este NumberFormatException', 'for "abc", getCause() is a NumberFormatException'), check: (x) => x.extra.cause === 'NumberFormatException' },
      { league: 'gold', label: L('fără catch (Exception e) sau catch (Throwable e)', 'no catch (Exception e) or catch (Throwable e)'), check: (x) => !/catch\s*\(\s*(final\s+)?(Exception|Throwable|RuntimeException)\s+\w+\s*\)/.test(codeOnly(x.code)) },
      { league: 'legend', label: L('Integer.parseInt apare o singură dată: average și report refolosesc parseGrade', 'Integer.parseInt appears once: average and report reuse parseGrade'), check: (x) => (codeOnly(x.code).match(/Integer\s*\.\s*(parseInt|valueOf)\s*\(/g) || []).length === 1 },
    ],
    probe: (c, extra) => { const r = c.I.guard(() => c.I.callByName('parseGrade', ['abc'])); extra.cause = (!r.ok && r.ex && r.ex.f.cause) ? r.ex.f.cause.cls.name : null; },
    hints: [L('Verifică <code>null</code> cu un <code>if</code> înainte de <code>trim()</code>: Laboratorul 5 recomandă să nu te bazezi pe prinderea lui <code>NullPointerException</code>.', 'Check <code>null</code> with an <code>if</code> before <code>trim()</code>: Laboratory 5 advises not to rely on catching <code>NullPointerException</code>.'),
      L('O excepție verificată trebuie prinsă sau declarată cu <code>throws</code>; în <code>average</code> o prinzi și treci la nota următoare.', 'A checked exception must be caught or declared with <code>throws</code>; in <code>average</code> you catch it and move on to the next grade.')],
  });

  // ===== Ch 7 · Exercise 3: points in a CSV "file" =====
  const BOOK_POINTS = [[2, 3, 7], [-1, 3, 4], [5, 4, 0], [4, -2, 6]];
  const ptCsv = (pts) => 'x,y,z\n' + pts.map(p => p.join(',') + '\n').join('');
  const ptList = (c, l) => l && l.a ? '[' + l.a.map(o => `(${c.str(o.f.x)}, ${c.str(o.f.y)}, ${c.str(o.f.z)})`).join(', ') + ']' : c.str(l);
  const ptJs = (pts) => '[' + pts.map(p => `(${p.join(', ')})`).join(', ') + ']';
  const showCsv = (s) => s.replace(/\n/g, '\\n');
  C.push({
    id: 'points', ch: 7, kind: 'tests', icon: 'file',
    src: L('Cap. 7 · Exercițiul 3', 'Ch. 7 · Exercise 3'),
    title: L('Punctele din fișierul CSV', 'The Points in the CSV File'),
    blurb: L('Scrie, citește, adaugă și inserează puncte (x, y, z) într-un CSV.', 'Write, read, append and insert (x, y, z) points in a CSV.'),
    statement: L(
      `<p>Exercițiul 3 din capitolul 7, cu punctele din carte <code>(2,3,7), (-1,3,4), (5,4,0), (4,-2,6)</code>. În browser nu avem disc, așa că „fișierul” CSV este un <code>String</code>: un antet <code>x,y,z</code>, apoi câte o linie pentru fiecare punct, fiecare linie terminată cu <code>\\n</code>.</p><pre>class Point                                   // câmpurile int x, y, z; Point(int x, int y, int z)
static String toCsv(List&lt;Point&gt; points)       // "x,y,z\\n2,3,7\\n-1,3,4\\n..."
static List&lt;Point&gt; fromCsv(String csv)        // sare antetul, liniile goale și liniile greșite;
                                              // spațiile din jurul numerelor sunt permise
static String append(String csv, Point p)     // adaugă (1,4,1) la final
static String insertAfter(String csv, Point after, Point p)
    // inserează (3,-6,2) după linia lui (5,4,0); dacă after lipsește, adaugă la final</pre><p class="note">Liga Legendă: <code>Point</code> scris ca <code>record</code>, ca în cerința „Extra” din carte.</p>`,
      `<p>Exercise 3 of chapter 7, with the book's points <code>(2,3,7), (-1,3,4), (5,4,0), (4,-2,6)</code>. There is no disk in the browser, so the CSV "file" is a <code>String</code>: a header <code>x,y,z</code>, then one line per point, each line ending with <code>\\n</code>.</p><pre>class Point                                   // int fields x, y, z; Point(int x, int y, int z)
static String toCsv(List&lt;Point&gt; points)       // "x,y,z\\n2,3,7\\n-1,3,4\\n..."
static List&lt;Point&gt; fromCsv(String csv)        // skips the header, blank lines and broken lines;
                                              // spaces around the numbers are allowed
static String append(String csv, Point p)     // adds (1,4,1) at the end
static String insertAfter(String csv, Point after, Point p)
    // inserts (3,-6,2) after the line of (5,4,0); if after is missing, appends at the end</pre><p class="note">Legend league: <code>Point</code> written as a <code>record</code>, as in the book's "Extra" requirement.</p>`),
    starter: `import java.util.*;

class Point {
    int x, y, z;

    Point(int x, int y, int z) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

public class Main {
    static String toCsv(List<Point> points) {
        String csv = "x,y,z\\n";
        // TODO: one line per point
        return csv;
    }

    static List<Point> fromCsv(String csv) {
        List<Point> points = new ArrayList<>();
        // TODO: csv.split("\\n"), skip the header, Integer.parseInt(...)
        return points;
    }

    static String append(String csv, Point p) {
        return csv; // TODO
    }

    static String insertAfter(String csv, Point after, Point p) {
        return csv; // TODO
    }

    public static void main(String[] args) {
        List<Point> points = List.of(new Point(2, 3, 7), new Point(-1, 3, 4), new Point(5, 4, 0), new Point(4, -2, 6));
        String csv = toCsv(points);
        System.out.print(csv);
    }
}
`,
    ref: `import java.util.*;
record Point(int x,int y,int z){String line(){return x+","+y+","+z;}}
public class Main{
static String toCsv(List<Point> ps){StringBuilder b=new StringBuilder("x,y,z\\n");for(Point p:ps)b.append(p.line()).append('\\n');return b.toString();}
static List<Point> fromCsv(String csv){List<Point> r=new ArrayList<>();String[] ls=csv.split("\\n");for(int i=1;i<ls.length;i++){String[] t=ls[i].split(",");if(t.length!=3)continue;try{r.add(new Point(Integer.parseInt(t[0].trim()),Integer.parseInt(t[1].trim()),Integer.parseInt(t[2].trim())));}catch(NumberFormatException e){}}return r;}
static String append(String csv,Point p){return csv+p.line()+"\\n";}
static String insertAfter(String csv,Point a,Point p){List<Point> ps=new ArrayList<>(fromCsv(csv));int i=ps.indexOf(a);if(i<0)ps.add(p);else ps.add(i+1,p);return toCsv(ps);}}`,
    tests: [
      { name: L('Salvare în CSV', 'Saving to CSV'), show: 'toCsv([(2,3,7), (-1,3,4), (5,4,0), (4,-2,6)])', want: showCsv(ptCsv(BOOK_POINTS)), run: (c) => eq(showCsv(c.call('toCsv', c.list(BOOK_POINTS.map(p => c.obj('Point', ...p))))), showCsv(ptCsv(BOOK_POINTS))) },
      { name: L('Citire din CSV', 'Reading from CSV'), show: 'fromCsv("x,y,z\\n2,3,7\\n...")', want: ptJs(BOOK_POINTS), run: (c) => eq(ptList(c, c.call('fromCsv', ptCsv(BOOK_POINTS))), ptJs(BOOK_POINTS)) },
      { name: L('Adăugare la final', 'Appending'), show: 'append(csv, new Point(1, 4, 1))', want: showCsv(ptCsv([...BOOK_POINTS, [1, 4, 1]])), run: (c) => eq(showCsv(c.call('append', ptCsv(BOOK_POINTS), c.obj('Point', 1, 4, 1))), showCsv(ptCsv([...BOOK_POINTS, [1, 4, 1]]))) },
      { name: L('Inserare după (5,4,0)', 'Insert after (5,4,0)'), show: 'insertAfter(csv, new Point(5, 4, 0), new Point(3, -6, 2))', want: showCsv(ptCsv([[2, 3, 7], [-1, 3, 4], [5, 4, 0], [3, -6, 2], [4, -2, 6]])), run: (c) => eq(showCsv(c.call('insertAfter', ptCsv(BOOK_POINTS), c.obj('Point', 5, 4, 0), c.obj('Point', 3, -6, 2))), showCsv(ptCsv([[2, 3, 7], [-1, 3, 4], [5, 4, 0], [3, -6, 2], [4, -2, 6]]))) },
    ],
    validators: [
      { name: L('Linii goale și greșite', 'Blank and broken lines'), run: (c) => eq(ptList(c, c.call('fromCsv', 'x,y,z\n1,2,3\n\noops\n4,five,6\n7, 8, 9\n')), '[(1, 2, 3), (7, 8, 9)]') },
      { name: L('Punct absent', 'A missing point'), run: (c) => eq(showCsv(c.call('insertAfter', ptCsv([[1, 1, 1]]), c.obj('Point', 9, 9, 9), c.obj('Point', 2, 2, 2))), showCsv(ptCsv([[1, 1, 1], [2, 2, 2]]))) },
      { name: L('Listă goală', 'Empty list'), run: (c) => { const s = c.call('toCsv', c.list([])); return eq(`${showCsv(s)} ${ptList(c, c.call('fromCsv', s))}`, 'x,y,z\\n []'); } },
      { name: L('Dus-întors', 'Round trip'), run: (c) => { const pts = [[0, 0, 0], [-10, 20, -30]]; return eq(ptList(c, c.call('fromCsv', c.call('toCsv', c.list(pts.map(p => c.obj('Point', ...p)))))), ptJs(pts)); } },
    ],
    bonus: [
      { league: 'silver', label: L('construiește textul cu StringBuilder, String.join sau Collectors.joining', 'builds the text with StringBuilder, String.join or Collectors.joining'), check: (x) => /\bStringBuilder\b|String\s*\.\s*join\s*\(|joining\s*\(/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('prinde precis NumberFormatException pentru liniile greșite', 'catches NumberFormatException precisely for broken lines'), check: (x) => /catch\s*\(\s*(final\s+)?NumberFormatException\b/.test(codeOnly(x.code)) },
      { league: 'legend', label: L('Point este un record', 'Point is a record'), check: (x) => { const k = x.cls('Point'); return !!(k && k.kind === 'record'); } },
    ],
    hints: [L('<code>csv.split("\\n")</code> dă liniile; prima este antetul. Pentru fiecare linie, <code>line.split(",")</code> și <code>Integer.parseInt(t.trim())</code>.', '<code>csv.split("\\n")</code> gives the lines; the first is the header. For each line, <code>line.split(",")</code> and <code>Integer.parseInt(t.trim())</code>.'),
      L('Pentru inserare: citește punctele cu <code>fromCsv</code>, inserează în listă cu <code>add(index, p)</code> și scrie din nou cu <code>toCsv</code>. La un record, <code>indexOf</code> găsește punctul după valori.', 'To insert: read the points with <code>fromCsv</code>, insert into the list with <code>add(index, p)</code> and write it back with <code>toCsv</code>. With a record, <code>indexOf</code> finds the point by its values.')],
  });

  // ===== Ch 8 · Exercises 1–2: maps with scores and books =====
  const SCORES = [['Ana', 95], ['Bogdan', 78], ['Carmen', 88], ['Dan', 95], ['Eva', 67]];
  const BOOKS = [['The Hobbit', 'J.R.R. Tolkien'], ['Dune', 'Frank Herbert'], ['Ion', 'Liviu Rebreanu'], ['Moara cu noroc', 'Ioan Slavici'], ['Clean Code', 'Robert C. Martin']];
  C.push({
    id: 'scores', ch: 8, kind: 'tests', icon: 'trophy', visual: 'catalog',
    src: L('Cap. 8 · Exercițiile 1–2', 'Ch. 8 · Exercises 1–2'),
    title: L('Clasamentul și biblioteca', 'The Leaderboard and the Library'),
    blurb: L('HashMap cu punctaje, TreeMap cu cărți și Comparator.comparing.', 'A HashMap of scores, a TreeMap of books and Comparator.comparing.'),
    statement: L(
      `<p>Exercițiile 1 și 2 din capitolul 8.</p><pre>// Ex. 1: HashMap nume → punctaj
static String topStudent(Map&lt;String, Integer&gt; scores)        // cel mai mare punctaj; la egalitate, primul alfabetic; null dacă e gol
static List&lt;String&gt; byScoreDesc(Map&lt;String, Integer&gt; scores) // "Ana=95", "Dan=95", ...: descrescător, la egalitate alfabetic
// Ex. 2: TreeMap titlu → autor
static String titles(TreeMap&lt;String, String&gt; books)          // titlurile în ordine alfabetică, separate de ", "
static String firstAuthor(TreeMap&lt;String, String&gt; books)     // autorul primului titlu alfabetic; null dacă e gol</pre><p>Datele de test: Ana 95, Bogdan 78, Carmen 88, Dan 95, Eva 67 și cărțile <i>The Hobbit</i>, <i>Dune</i>, <i>Ion</i>, <i>Moara cu noroc</i>, <i>Clean Code</i>.</p>`,
      `<p>Exercises 1 and 2 of chapter 8.</p><pre>// Ex. 1: a HashMap name → score
static String topStudent(Map&lt;String, Integer&gt; scores)        // the highest score; alphabetically first on ties; null if empty
static List&lt;String&gt; byScoreDesc(Map&lt;String, Integer&gt; scores) // "Ana=95", "Dan=95", ...: descending, alphabetical on ties
// Ex. 2: a TreeMap title → author
static String titles(TreeMap&lt;String, String&gt; books)          // the titles in alphabetical order, separated by ", "
static String firstAuthor(TreeMap&lt;String, String&gt; books)     // the author of the alphabetically first title; null if empty</pre><p>The test data: Ana 95, Bogdan 78, Carmen 88, Dan 95, Eva 67 and the books <i>The Hobbit</i>, <i>Dune</i>, <i>Ion</i>, <i>Moara cu noroc</i>, <i>Clean Code</i>.</p>`),
    starter: `import java.util.*;

public class Main {
    static String topStudent(Map<String, Integer> scores) {
        String best = null;
        for (String name : scores.keySet()) {
            // TODO
        }
        return best;
    }

    static List<String> byScoreDesc(Map<String, Integer> scores) {
        List<String> names = new ArrayList<>(scores.keySet());
        // TODO: names.sort(Comparator.comparing(...))
        List<String> result = new ArrayList<>();
        for (String n : names) {
            result.add(n + "=" + scores.get(n));
        }
        return result;
    }

    static String titles(TreeMap<String, String> books) {
        return ""; // TODO
    }

    static String firstAuthor(TreeMap<String, String> books) {
        return null; // TODO
    }

    public static void main(String[] args) {
        Map<String, Integer> scores = new HashMap<>();
        scores.put("Ana", 95);
        scores.put("Bogdan", 78);
        scores.put("Carmen", 88);
        System.out.println(byScoreDesc(scores));
    }
}
`,
    ref: `import java.util.*;public class Main{
static List<String> byScoreDesc(Map<String,Integer> s){List<Map.Entry<String,Integer>> e=new ArrayList<>(s.entrySet());e.sort(Comparator.comparing((Map.Entry<String,Integer> x)->-x.getValue()).thenComparing(Map.Entry::getKey));List<String> r=new ArrayList<>();for(Map.Entry<String,Integer> x:e)r.add(x.getKey()+"="+x.getValue());return r;}
static String topStudent(Map<String,Integer> s){List<String> r=byScoreDesc(s);return r.isEmpty()?null:r.get(0).split("=")[0];}
static String titles(TreeMap<String,String> b){return String.join(", ",b.keySet());}
static String firstAuthor(TreeMap<String,String> b){return b.isEmpty()?null:b.firstEntry().getValue();}}`,
    tests: [
      { name: L('Ex. 1: cel mai bun student', 'Ex. 1: the top student'), show: 'topStudent({Ana=95, Bogdan=78, Carmen=88, Dan=95, Eva=67})', want: 'Ana', run: (c) => { c.bars = SCORES.map(([n, v]) => [n, v]); return eq(c.call('topStudent', c.map('HashMap', SCORES)), 'Ana'); } },
      { name: L('Ex. 1: sortare descrescătoare', 'Ex. 1: descending sort'), show: 'byScoreDesc(scores)', want: '[Ana=95, Dan=95, Carmen=88, Bogdan=78, Eva=67]', run: (c) => { c.bars = [['Ana', 95], ['Dan', 95], ['Carmen', 88], ['Bogdan', 78], ['Eva', 67]]; return eq(c.str(c.call('byScoreDesc', c.map('HashMap', SCORES))), '[Ana=95, Dan=95, Carmen=88, Bogdan=78, Eva=67]'); } },
      { name: L('Ex. 2: titlurile', 'Ex. 2: the titles'), show: 'titles(books)', want: 'Clean Code, Dune, Ion, Moara cu noroc, The Hobbit', run: (c) => eq(c.call('titles', c.map('TreeMap', BOOKS)), 'Clean Code, Dune, Ion, Moara cu noroc, The Hobbit') },
      { name: L('Ex. 2: primul autor', 'Ex. 2: the first author'), show: 'firstAuthor(books)', want: 'Robert C. Martin', run: (c) => eq(c.call('firstAuthor', c.map('TreeMap', BOOKS)), 'Robert C. Martin') },
    ],
    validators: [
      { name: L('Hărți goale', 'Empty maps'), run: (c) => eq(`${c.call('topStudent', c.map('HashMap', []))} ${c.str(c.call('byScoreDesc', c.map('HashMap', []))) } ${c.call('firstAuthor', c.map('TreeMap', []))} "${c.call('titles', c.map('TreeMap', []))}"`, 'null [] null ""') },
      { name: L('Egalitate', 'A tie'), run: (c) => eq(c.call('topStudent', c.map('HashMap', [['Zoe', 70], ['Mihai', 70], ['Ioana', 69]])), 'Mihai') },
      { name: L('Un singur student', 'A single student'), run: (c) => eq(`${c.call('topStudent', c.map('HashMap', [['Ion', 50]]))} ${c.str(c.call('byScoreDesc', c.map('HashMap', [['Ion', 50]])))}`, 'Ion [Ion=50]') },
      { name: L('Multe punctaje', 'Many scores'), run: (c) => { const rows = Array.from({ length: 20 }, (_, i) => ['S' + String(i).padStart(2, '0'), (i * 37) % 11]); const want = rows.slice().sort((a, b) => b[1] - a[1] || cmpStr(a[0], b[0])).map(([k, v]) => k + '=' + v); return eq(c.str(c.call('byScoreDesc', c.map('HashMap', rows))), listStr(want)); } },
    ],
    bonus: [
      { league: 'silver', label: L('folosește Comparator.comparing(...), ca în cerință', 'uses Comparator.comparing(...), as required'), check: (x) => /Comparator\s*\.\s*comparing\w*\s*\(/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('parcurge intrările cu Map.Entry / entrySet()', 'walks the entries with Map.Entry / entrySet()'), check: (x) => /\bentrySet\s*\(|Map\s*\.\s*Entry\b/.test(codeOnly(x.code)) },
      { league: 'legend', label: L('firstAuthor fără buclă: firstEntry() sau firstKey()', 'firstAuthor without a loop: firstEntry() or firstKey()'), check: (x) => /\.\s*(firstEntry|firstKey|getFirst|sequencedKeySet)\s*\(/.test(codeOnly(x.code)) },
    ],
    hints: [L('<code>Comparator.comparing((Map.Entry&lt;String, Integer&gt; e) -&gt; -e.getValue()).thenComparing(Map.Entry::getKey)</code>', '<code>Comparator.comparing((Map.Entry&lt;String, Integer&gt; e) -&gt; -e.getValue()).thenComparing(Map.Entry::getKey)</code>'),
      L('Un <code>TreeMap</code> e deja sortat după cheie: <code>books.firstEntry().getValue()</code>.', 'A <code>TreeMap</code> is already sorted by key: <code>books.firstEntry().getValue()</code>.')],
  });

  // ===== Ch 9 · Exercise 2: sealed shapes and pattern matching =====
  C.push({
    id: 'patterns', ch: 9, kind: 'tests', icon: 'switch', visual: 'shapes',
    src: L('Cap. 9 · Exercițiul 2', 'Ch. 9 · Exercise 2'),
    title: L('Forme sigilate', 'Sealed Shapes'),
    blurb: L('Records, interfața sealed Shape și switch cu tipare, gărzi when și _.', 'Records, the sealed Shape interface and pattern switch, when guards and _.'),
    statement: L(
      `<p>Exercițiul 2 din capitolul 9 reface ierarhia din capitolul 5 cu records sub o interfață <code>sealed</code> (date, exact ca în carte). Scrie, cu <code>switch</code> pe tipare:</p><pre>static double area(Shape s)      // Circle: Math.PI·r², Rectangle: w·h, Triangle: b·h/2
static String describe(Shape s)  // "circle r=1.0", "square 2.0" (dreptunghi cu width == height),
                                 // "rectangle 2.0x3.0", "triangle b=3.0 h=4.0"
static String kind(Shape s)      // exemplul din carte: Circle → "round",
                                 // Rectangle cu width &gt; 10 → "wide", altfel → "angular"</pre><p>Nu e nevoie de <code>default</code>: interfața e sealed, iar compilatorul verifică că sunt acoperite toate cazurile.</p>`,
      `<p>Exercise 2 of chapter 9 rebuilds the chapter 5 hierarchy with records under a <code>sealed</code> interface (given, exactly as in the book). Write, with a pattern <code>switch</code>:</p><pre>static double area(Shape s)      // Circle: Math.PI·r², Rectangle: w·h, Triangle: b·h/2
static String describe(Shape s)  // "circle r=1.0", "square 2.0" (a rectangle with width == height),
                                 // "rectangle 2.0x3.0", "triangle b=3.0 h=4.0"
static String kind(Shape s)      // the book's example: Circle → "round",
                                 // Rectangle with width &gt; 10 → "wide", otherwise → "angular"</pre><p>No <code>default</code> is needed: the interface is sealed, and the compiler checks that every case is covered.</p>`),
    starter: `sealed interface Shape
        permits Circle, Rectangle, Triangle { }

record Circle(double radius) implements Shape { }
record Rectangle(double width, double height) implements Shape { }
record Triangle(double base, double height) implements Shape { }

public class Main {
    static double area(Shape s) {
        if (s instanceof Circle c) {
            return Math.PI * c.radius() * c.radius();
        }
        return 0; // TODO: Rectangle, Triangle
    }

    static String describe(Shape s) {
        return "?"; // TODO
    }

    static String kind(Shape s) {
        return "?"; // TODO
    }

    public static void main(String[] args) {
        System.out.println(area(new Circle(1)));
    }
}
`,
    ref: `sealed interface Shape permits Circle,Rectangle,Triangle{}record Circle(double radius)implements Shape{}record Rectangle(double width,double height)implements Shape{}record Triangle(double base,double height)implements Shape{}
public class Main{static double area(Shape s){return switch(s){case Circle c->Math.PI*c.radius()*c.radius();case Rectangle(double w,double h)->w*h;case Triangle(double b,double h)->b*h/2;};}
static String describe(Shape s){return switch(s){case Circle c->"circle r="+c.radius();case Rectangle(double w,double h) when w==h->"square "+w;case Rectangle(double w,double h)->"rectangle "+w+"x"+h;case Triangle(double b,double h)->"triangle b="+b+" h="+h;};}
static String kind(Shape s){return switch(s){case Circle _->"round";case Rectangle(double w,_) when w>10->"wide";case Rectangle _,Triangle _->"angular";};}}`,
    tests: [
      { name: L('Aria triunghiului', 'Triangle area'), show: 'area(new Triangle(3, 4))', want: '6.0', run: (c) => { const a = asNum(c.call('area', c.obj('Triangle', c.dbl(3), c.dbl(4)))); c.draw = [{ k: 'Triangle', p: [3, 4], area: a, ok: Math.abs(a - 6) < 1e-9 }]; return near(a, 6); } },
      { name: L('Descrieri', 'Descriptions'), show: 'describe(Circle(1)), describe(Rectangle(2,2)), describe(Rectangle(2,3))', want: 'circle r=1.0 | square 2.0 | rectangle 2.0x3.0', run: (c) => {
        const r = [c.obj('Circle', c.dbl(1)), c.obj('Rectangle', c.dbl(2), c.dbl(2)), c.obj('Rectangle', c.dbl(2), c.dbl(3))].map(o => c.call('describe', o));
        c.draw = [{ k: 'Circle', p: [1], label: r[0], ok: r[0] === 'circle r=1.0' }, { k: 'Square', p: [2], label: r[1], ok: r[1] === 'square 2.0' }, { k: 'Rectangle', p: [2, 3], label: r[2], ok: r[2] === 'rectangle 2.0x3.0' }];
        return eq(r.join(' | '), 'circle r=1.0 | square 2.0 | rectangle 2.0x3.0');
      } },
      { name: L('kind() din carte', 'The book\'s kind()'), show: 'kind(Circle(5)), kind(Rectangle(12, 1)), kind(Rectangle(3, 9)), kind(Triangle(2, 2))', want: 'round | wide | angular | angular', run: (c) => {
        const objs = [c.obj('Circle', c.dbl(5)), c.obj('Rectangle', c.dbl(12), c.dbl(1)), c.obj('Rectangle', c.dbl(3), c.dbl(9)), c.obj('Triangle', c.dbl(2), c.dbl(2))];
        const r = objs.map(o => c.call('kind', o));
        c.draw = [{ k: 'Circle', p: [5], label: r[0], ok: r[0] === 'round' }, { k: 'Rectangle', p: [12, 1], label: r[1], ok: r[1] === 'wide' }, { k: 'Rectangle', p: [3, 9], label: r[2], ok: r[2] === 'angular' }, { k: 'Triangle', p: [2, 2], label: r[3], ok: r[3] === 'angular' }];
        return eq(r.join(' | '), 'round | wide | angular | angular');
      } },
    ],
    validators: [
      { name: L('Triunghi descris', 'A triangle described'), run: (c) => eq(c.call('describe', c.obj('Triangle', c.dbl(3), c.dbl(4))), 'triangle b=3.0 h=4.0') },
      { name: L('Aria cercului', 'Circle area'), run: (c) => near(asNum(c.call('area', c.obj('Circle', c.dbl(2)))), 4 * Math.PI) },
      { name: L('Aria dreptunghiului', 'Rectangle area'), run: (c) => near(asNum(c.call('area', c.obj('Rectangle', c.dbl(2.5), c.dbl(4)))), 10) },
      { name: L('Limita gărzii', 'The guard boundary'), run: (c) => eq([c.obj('Rectangle', c.dbl(10), c.dbl(1)), c.obj('Rectangle', c.dbl(10.5), c.dbl(1))].map(o => c.call('kind', o)).join(' | '), 'angular | wide') },
      { name: L('Pătrat mare', 'A large square'), run: (c) => eq(`${c.call('describe', c.obj('Rectangle', c.dbl(11), c.dbl(11)))} | ${c.call('kind', c.obj('Rectangle', c.dbl(11), c.dbl(11)))}`, 'square 11.0 | wide') },
    ],
    bonus: [
      { league: 'silver', label: L('folosește switch cu tipare', 'uses a pattern switch'), check: (x) => /case\s+(Circle|Rectangle|Triangle)\b/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('fără instanceof și fără if', 'no instanceof and no if'), check: (x) => !/\b(instanceof|if)\b/.test(codeOnly(x.code)) },
      { league: 'legend', label: L('deconstrucție de record, gardă when și tiparul _', 'record deconstruction, a when guard and the _ pattern'), check: (x) => { const s = codeOnly(x.code); return /case\s+(Circle|Rectangle|Triangle)\s*\(/.test(s) && /\bwhen\b/.test(s) && /(case\s+\w+\s+_\b|[(,]\s*_\s*[,)])/.test(s); } },
    ],
    hints: [L('<code>return switch (s) { case Circle c -&gt; ...; case Rectangle r -&gt; ...; case Triangle t -&gt; ...; };</code>', '<code>return switch (s) { case Circle c -&gt; ...; case Rectangle r -&gt; ...; case Triangle t -&gt; ...; };</code>'),
      L('Exemplul din carte: <code>case Rectangle(double w, _) when w &gt; 10 -&gt; "wide";</code> și <code>case Rectangle _, Triangle _ -&gt; "angular";</code>', 'The book\'s example: <code>case Rectangle(double w, _) when w &gt; 10 -&gt; "wide";</code> and <code>case Rectangle _, Triangle _ -&gt; "angular";</code>')],
  });

  // ===== Ch 9 · Exercises 1 and 4: a record Student and a switch expression calculator =====
  const recThrow = (c, fn, ex) => { const e = c.expectThrow(fn, ex); return ex + (e.f.message ? ': ' + e.f.message : ''); };
  C.push({
    id: 'records', ch: 9, kind: 'tests', icon: 'record',
    src: L('Cap. 9 · Exercițiile 1 și 4', 'Ch. 9 · Exercises 1 and 4'),
    title: L('Recorduri și switch', 'Records and switch'),
    blurb: L('Student din Laboratorul 6 devine record, iar calculatorul din cap. 2 primește un switch expression.', 'The Lab 6 Student becomes a record, and the chapter 2 calculator gets a switch expression.'),
    statement: L(
      `<p><b>Exercițiul 1.</b> Rescrie clasa <code>Student</code> din Laboratorul 6 (name, surname, group) ca record, cu un constructor compact care:</p><ul><li>elimină spațiile de la capete din <code>name</code> și <code>surname</code> (ca <code>name = name.trim()</code> din carte);</li><li>respinge numele goale: <code>IllegalArgumentException("Empty name")</code> dacă <code>name</code> sau <code>surname</code> este <code>null</code> sau gol după <code>trim()</code>.</li></ul><p><b>Exercițiul 4.</b> Calculatorul din capitolul 2, cu operația aleasă printr-un switch <i>expression</i>:</p><pre>static double calculate(double a, char op, double b)  // + - * / %
    // alt operator: IllegalArgumentException("Unknown operator: " + op), din ramura default</pre>`,
      `<p><b>Exercise 1.</b> Rewrite the <code>Student</code> class from Laboratory 6 (name, surname, group) as a record, with a compact constructor that:</p><ul><li>trims the spaces from <code>name</code> and <code>surname</code> (like the book's <code>name = name.trim()</code>);</li><li>rejects empty names: <code>IllegalArgumentException("Empty name")</code> if <code>name</code> or <code>surname</code> is <code>null</code> or empty after <code>trim()</code>.</li></ul><p><b>Exercise 4.</b> The chapter 2 calculator, with the operation picked by a switch <i>expression</i>:</p><pre>static double calculate(double a, char op, double b)  // + - * / %
    // any other operator: IllegalArgumentException("Unknown operator: " + op), from the default arm</pre>`),
    starter: `class Student {
    String name;
    String surname;
    int group;

    public Student(String name, String surname, int group) {
        this.name = name;
        this.surname = surname;
        this.group = group;
    }

    public String toString() {
        return name + ", " + surname + ", " + group;
    }
}

public class Main {
    static double calculate(double a, char op, double b) {
        if (op == '+') {
            return a + b;
        }
        return 0; // TODO: a switch expression
    }

    public static void main(String[] args) {
        System.out.println(new Student("Ana", "Pop", 4321));
        System.out.println(calculate(7, '/', 2));
    }
}
`,
    ref: `record Student(String name,String surname,int group){Student{if(name==null||surname==null||name.isBlank()||surname.isBlank())throw new IllegalArgumentException("Empty name");name=name.trim();surname=surname.trim();}}
public class Main{static double calculate(double a,char op,double b){return switch(op){case '+'->a+b;case '-'->a-b;case '*'->a*b;case '/'->a/b;case '%'->a%b;default->throw new IllegalArgumentException("Unknown operator: "+op);};}}`,
    tests: [
      { name: L('Ex. 1: record cu trim()', 'Ex. 1: a record with trim()'), show: 'new Student(" Ana ", "Pop", 4321)', want: 'Student[name=Ana, surname=Pop, group=4321]', run: (c) => eq(c.str(c.obj('Student', ' Ana ', 'Pop', 4321)), 'Student[name=Ana, surname=Pop, group=4321]') },
      { name: L('Ex. 1: equals()', 'Ex. 1: equals()'), show: 'new Student("Ion", "Rusu", 4323).equals(new Student("Ion", "Rusu", 4323))', want: 'true', run: (c) => eq(c.inv(c.obj('Student', 'Ion', 'Rusu', 4323), 'equals', c.obj('Student', 'Ion', 'Rusu', 4323)), true) },
      { name: L('Ex. 1: nume gol', 'Ex. 1: an empty name'), show: 'new Student("", "Pop", 4321)', want: 'IllegalArgumentException: Empty name', run: (c) => eq(recThrow(c, () => c.I.newObject('Student', ['', 'Pop', 4321]), 'IllegalArgumentException'), 'IllegalArgumentException: Empty name') },
      { name: L('Ex. 4: calculatorul', 'Ex. 4: the calculator'), show: 'calculate(7, \'/\', 2), calculate(6, \'*\', 7)', want: '3.5, 42.0', run: (c) => eq(`${fmtNum(asNum(c.call('calculate', c.dbl(7), M.chr('/'), c.dbl(2))))}, ${fmtNum(asNum(c.call('calculate', c.dbl(6), M.chr('*'), c.dbl(7))))}`, '3.5, 42.0') },
    ],
    validators: [
      { name: L('Operator necunoscut', 'Unknown operator'), run: (c) => eq(recThrow(c, () => c.I.callByName('calculate', [c.dbl(2), M.chr('^'), c.dbl(3)]), 'IllegalArgumentException'), 'IllegalArgumentException: Unknown operator: ^') },
      { name: L('Prenume doar din spații', 'A surname made of spaces'), run: (c) => eq(recThrow(c, () => c.I.newObject('Student', ['Dan', '   ', 4322]), 'IllegalArgumentException'), 'IllegalArgumentException: Empty name') },
      { name: L('null', 'null'), run: (c) => eq(recThrow(c, () => c.I.newObject('Student', [null, 'Pop', 4321]), 'IllegalArgumentException'), 'IllegalArgumentException: Empty name') },
      { name: L('Celelalte operații', 'The other operations'), run: (c) => eq(['+', '-', '%'].map(o => fmtNum(asNum(c.call('calculate', c.dbl(7), M.chr(o), c.dbl(2))))).join(', '), '9.0, 5.0, 1.0') },
      { name: L('hashCode() și HashSet', 'hashCode() and HashSet'), run: (c) => { const a = c.obj('Student', 'Ana', 'Pop', 4321), b = c.obj('Student', ' Ana', 'Pop ', 4321); return eq(`${c.inv(a, 'hashCode') === c.inv(b, 'hashCode')} ${c.inv(a, 'equals', b)}`, 'true true'); } },
    ],
    bonus: [
      { league: 'silver', label: L('Student este un record', 'Student is a record'), check: (x) => { const k = x.cls('Student'); return !!(k && k.kind === 'record'); } },
      { league: 'gold', label: L('validarea e într-un constructor compact', 'the validation is in a compact constructor'), check: (x) => { const k = x.cls('Student'); return !!(k && k.compact); } },
      { league: 'legend', label: L('calculate folosește un switch expression cu -> (fără if și fără break)', 'calculate uses a switch expression with -> (no if and no break)'), check: (x) => { const b = methodBody(x.code, 'calculate'); return /\bswitch\s*\(/.test(b) && /->/.test(b) && !/\b(if|break)\b/.test(b); } },
    ],
    hints: [L('Constructorul compact nu are parametri în paranteze: <code>public Student { ... name = name.trim(); }</code>', 'The compact constructor has no parameter list: <code>public Student { ... name = name.trim(); }</code>'),
      L('<code>return switch (op) { case \'+\' -&gt; a + b; ... default -&gt; throw new IllegalArgumentException(...); };</code>', '<code>return switch (op) { case \'+\' -&gt; a + b; ... default -&gt; throw new IllegalArgumentException(...); };</code>')],
  });

  // ===== Ch 9 · Exercise 3: a stream pipeline over the Lab 6 students =====
  const LAB6 = [['Ana', 'Pop', 4321], ['Dan', 'Ionescu', 4322], ['Maria', 'Popa', 4321], ['Ion', 'Rusu', 4323], ['Alice', 'Johnson', 4321], ['Bob', 'Smith', 4322]];
  const lab6List = (c, rows) => c.list(rows.map(r => c.obj('Student', ...r)));
  C.push({
    id: 'streams', ch: 9, kind: 'tests', icon: 'stream', visual: 'catalog',
    src: L('Cap. 9 · Exercițiul 3', 'Ch. 9 · Exercise 3'),
    title: L('Fluxul de studenți', 'The Student Stream'),
    blurb: L('groupingBy, counting, joining: fără nicio buclă.', 'groupingBy, counting, joining: without a single loop.'),
    statement: L(
      `<p>Exercițiul 3 din capitolul 9: studenții din fișierul CSV al Laboratorului 6, prelucrați <b>doar cu stream-uri</b> (fără <code>for</code>, <code>while</code>, <code>do</code>). <code>record Student(String name, String surname, int group)</code> este dat.</p><pre>static Map&lt;Integer, Long&gt; countByGroup(List&lt;Student&gt; s)      // (a) groupingBy + counting
static String sortedNames(List&lt;Student&gt; s)                    // (b) "Alice, Ana, Bob, ..." (joining)
static int largestGroup(List&lt;Student&gt; s)                      // (c) grupa cu cei mai mulți studenți;
                                                               //     la egalitate, numărul mai mic; -1 pentru listă goală
static List&lt;String&gt; namesInGroup(List&lt;Student&gt; s, int group) // exemplul din carte: [Ana, Maria], sortate</pre>`,
      `<p>Exercise 3 of chapter 9: the students from the Laboratory 6 CSV file, processed <b>with streams only</b> (no <code>for</code>, <code>while</code>, <code>do</code>). <code>record Student(String name, String surname, int group)</code> is given.</p><pre>static Map&lt;Integer, Long&gt; countByGroup(List&lt;Student&gt; s)      // (a) groupingBy + counting
static String sortedNames(List&lt;Student&gt; s)                    // (b) "Alice, Ana, Bob, ..." (joining)
static int largestGroup(List&lt;Student&gt; s)                      // (c) the group with the most students;
                                                               //     the lower number on ties; -1 for an empty list
static List&lt;String&gt; namesInGroup(List&lt;Student&gt; s, int group) // the book's example: [Ana, Maria], sorted</pre>`),
    starter: `import java.util.*;
import java.util.stream.*;

record Student(String name, String surname, int group) { }

public class Main {
    static Map<Integer, Long> countByGroup(List<Student> students) {
        return students.stream()
                .collect(Collectors.groupingBy(Student::group, Collectors.counting()));
    }

    static String sortedNames(List<Student> students) {
        return ""; // TODO: map, sorted, Collectors.joining(", ")
    }

    static int largestGroup(List<Student> students) {
        return -1; // TODO
    }

    static List<String> namesInGroup(List<Student> students, int group) {
        return students.stream()
                .filter(s -> s.group() == group)
                .map(Student::name)
                .toList(); // TODO: sorted
    }

    public static void main(String[] args) {
        List<Student> students = List.of(
            new Student("Ana", "Pop", 4321), new Student("Dan", "Ionescu", 4322),
            new Student("Maria", "Popa", 4321), new Student("Ion", "Rusu", 4323));
        System.out.println(namesInGroup(students, 4321));
        System.out.println(countByGroup(students));
    }
}
`,
    ref: `import java.util.*;import java.util.stream.*;
record Student(String name,String surname,int group){}
public class Main{static Map<Integer,Long> countByGroup(List<Student> s){return s.stream().collect(Collectors.groupingBy(Student::group,TreeMap::new,Collectors.counting()));}
static String sortedNames(List<Student> s){return s.stream().map(Student::name).sorted().collect(Collectors.joining(", "));}
static int largestGroup(List<Student> s){return countByGroup(s).entrySet().stream().max(Map.Entry.<Integer,Long>comparingByValue().thenComparing(Map.Entry.comparingByKey(Comparator.reverseOrder()))).map(Map.Entry::getKey).orElse(-1);}
static List<String> namesInGroup(List<Student> s,int g){return s.stream().filter(x->x.group()==g).map(Student::name).sorted().toList();}}`,
    tests: [
      { name: L('(a) pe grupe', '(a) per group'), show: 'countByGroup(students)', want: '4321=3, 4322=2, 4323=1', run: (c) => { const m = c.call('countByGroup', lab6List(c, LAB6)); c.bars = m && m.entries ? m.entries(c.I).map(e => [c.str(e.k), asNum(e.v)]).sort() : []; return eq((mapEntries(c.I, m) || [c.str(m)]).sort().join(', '), '4321=3, 4322=2, 4323=1'); } },
      { name: L('(b) numele sortate', '(b) the sorted names'), show: 'sortedNames(students)', want: 'Alice, Ana, Bob, Dan, Ion, Maria', run: (c) => eq(c.call('sortedNames', lab6List(c, LAB6)), 'Alice, Ana, Bob, Dan, Ion, Maria') },
      { name: L('(c) grupa cea mai mare', '(c) the largest group'), show: 'largestGroup(students)', want: '4321', run: (c) => eq(c.call('largestGroup', lab6List(c, LAB6)), 4321) },
      { name: L('Exemplul din carte', 'The book\'s example'), show: 'namesInGroup(students, 4321)', want: '[Alice, Ana, Maria]', run: (c) => eq(c.str(c.call('namesInGroup', lab6List(c, LAB6), 4321)), '[Alice, Ana, Maria]') },
    ],
    validators: [
      { name: L('Listă goală', 'An empty list'), run: (c) => { const e = lab6List(c, []); return eq(`${c.str(c.call('countByGroup', e))} "${c.call('sortedNames', e)}" ${c.call('largestGroup', e)} ${c.str(c.call('namesInGroup', e, 1))}`, '{} "" -1 []'); } },
      { name: L('Egalitate între grupe', 'A tie between groups'), run: (c) => eq(c.call('largestGroup', lab6List(c, [['A', 'X', 4400], ['B', 'Y', 4300], ['C', 'Z', 4400], ['D', 'W', 4300]])), 4300) },
      { name: L('Grupă inexistentă', 'A missing group'), run: (c) => eq(c.str(c.call('namesInGroup', lab6List(c, LAB6), 9999)), '[]') },
      { name: L('Nume repetate', 'Repeated names'), run: (c) => eq(c.call('sortedNames', lab6List(c, [['Ion', 'A', 1], ['Ana', 'B', 1], ['Ion', 'C', 2]])), 'Ana, Ion, Ion') },
    ],
    metric: { kind: 'chars', label: L('caractere', 'characters') },
    gate: { label: L('fără bucle (for / while / do)', 'no loops (for / while / do)'), check: (x) => !hasLoop(x.code) },
    bonus: [
      { league: 'silver', label: L('folosește Collectors.joining', 'uses Collectors.joining'), check: (x) => /\bjoining\s*\(/.test(codeOnly(x.code)) },
      { league: 'gold', label: L('largestGroup refolosește countByGroup', 'largestGroup reuses countByGroup'), check: (x) => /countByGroup\s*\(/.test(methodBody(x.code, 'largestGroup')) },
      { league: 'legend', label: L('cod ≤ 760 caractere', 'code ≤ 760 characters'), check: (x) => x.size <= 760 },
    ],
    hints: [L('Pentru o hartă sortată: <code>Collectors.groupingBy(Student::group, TreeMap::new, Collectors.counting())</code>.', 'For a sorted map: <code>Collectors.groupingBy(Student::group, TreeMap::new, Collectors.counting())</code>.'),
      L('<code>map.entrySet().stream().max(Map.Entry.comparingByValue())</code> întoarce un <code>Optional</code>; termină cu <code>.map(Map.Entry::getKey).orElse(-1)</code>.', '<code>map.entrySet().stream().max(Map.Entry.comparingByValue())</code> returns an <code>Optional</code>; finish with <code>.map(Map.Entry::getKey).orElse(-1)</code>.')],
  });

  // ===== Labs 5–6 · CSVManager: the book's professors.csv and courses.csv =====
  const PROF_CSV = ['firstName,lastName', 'John,Doe', 'Jane,Smith', 'Robert,Johnson'];
  const COURSES_CSV = ['name,description,teacher,students',
    'Introduction to Programming,Learn the basics of programming,John Doe,"Alice Johnson, Bob Smith, Carol Brown"',
    'Data Structures and Algorithms,Advanced algorithms and data structures,Jane Smith,"David Lee, Emma Davis, Frank Wilson"',
    'Web Development,Creating web applications,Robert Johnson,"Grace Miller, Henry Taylor, Irene Anderson"',
    'Machine Learning,Fundamentals of machine learning,Susan Brown,"Jason Clark, Lisa White, Michael Turner"',
    'Database Management,Systems for managing data,William Davis,"Olivia Baker, Peter Evans, Rachel Harris"',
    'Mobile App Development,Developing mobile applications,Sophia Anderson,"Samuel King, Sarah Walker, Thomas Hall"'];
  const jsSplit = (line) => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  const jsByCourse = (lines) => { const r = []; lines.slice(1).forEach(l => { const f = jsSplit(l); if (f.length !== 4) return; r.push([f[0], f[3].split(',').map(s => s.trim()).filter(Boolean)]); }); return r; };
  const byCourseStr = (pairs) => pairs.slice().sort((a, b) => cmpStr(a[0], b[0])).map(([k, v]) => k + '=' + listStr(v)).join('; ');
  const fieldsStr = (c, l) => l && l.a ? l.a.length + ': ' + l.a.map(x => c.str(x)).join(' | ') : c.str(l);
  const mapPairs = (c, m) => m && m.entries ? m.entries(c.I).map(e => [c.str(e.k), e.v && e.v.a ? e.v.a.map(x => c.str(x)) : [c.str(e.v)]]) : null;
  C.push({
    id: 'csv', ch: 12, kind: 'tests', icon: 'file',
    src: L('Laboratoarele 5–6 · CSVManager', 'Laboratories 5–6 · CSVManager'),
    title: L('CSVManager', 'CSVManager'),
    blurb: L('Fișierele professors.csv și courses.csv din laborator, cu câmpuri între ghilimele.', 'The lab\'s professors.csv and courses.csv, with quoted fields.'),
    statement: L(
      `<p>Laboratoarele 5 și 6 citesc datele din <code>professors.csv</code> și <code>courses.csv</code>. Laboratorul 6 observă că împărțirea la virgulă nu ajunge: coloana <code>students</code> este între ghilimele și conține virgule:</p><pre>${COURSES_CSV[1]}</pre><p>Metodele primesc liniile fișierului ca <code>List&lt;String&gt;</code> (exact ce întoarce <code>Files.readAllLines(path)</code>); prima linie este antetul.</p><pre>static List&lt;String&gt; splitLine(String line)   // câmpurile; între ghilimele, virgula nu separă
static String joinLine(List&lt;String&gt; fields)  // inversul: pune între ghilimele câmpurile cu virgulă
static List&lt;String&gt; professorNames(List&lt;String&gt; lines)          // ["John Doe", "Jane Smith", ...]
static Map&lt;String, List&lt;String&gt;&gt; studentsByCourse(List&lt;String&gt; lines) // curs → studenții lui</pre><p>Liniile cu alt număr de câmpuri (2 la profesori, 4 la cursuri) se sar, fără excepții.</p>`,
      `<p>Laboratories 5 and 6 read the data from <code>professors.csv</code> and <code>courses.csv</code>. Laboratory 6 points out that splitting at commas is not enough: the <code>students</code> column is quoted and contains commas:</p><pre>${COURSES_CSV[1]}</pre><p>The methods receive the lines of the file as a <code>List&lt;String&gt;</code> (exactly what <code>Files.readAllLines(path)</code> returns); the first line is the header.</p><pre>static List&lt;String&gt; splitLine(String line)   // the fields; inside quotes, a comma does not separate
static String joinLine(List&lt;String&gt; fields)  // the inverse: quotes the fields that contain a comma
static List&lt;String&gt; professorNames(List&lt;String&gt; lines)          // ["John Doe", "Jane Smith", ...]
static Map&lt;String, List&lt;String&gt;&gt; studentsByCourse(List&lt;String&gt; lines) // course → its students</pre><p>Lines with a different number of fields (2 for professors, 4 for courses) are skipped, without exceptions.</p>`),
    starter: `import java.util.*;

class CSVManager {
    static List<String> splitLine(String line) {
        return Arrays.asList(line.split(",")); // TODO: quoted fields
    }

    static String joinLine(List<String> fields) {
        return String.join(",", fields); // TODO: quotes
    }

    static List<String> professorNames(List<String> lines) {
        List<String> names = new ArrayList<>();
        // TODO
        return names;
    }

    static Map<String, List<String>> studentsByCourse(List<String> lines) {
        Map<String, List<String>> result = new LinkedHashMap<>();
        // TODO
        return result;
    }
}

public class Main {
    public static void main(String[] args) {
        String line = "Introduction to Programming,Learn the basics of programming,John Doe,\\"Alice Johnson, Bob Smith, Carol Brown\\"";
        System.out.println(CSVManager.splitLine(line).size() + " fields");
    }
}
`,
    ref: `import java.util.*;
class CSVManager{static List<String> splitLine(String s){List<String> r=new ArrayList<>();StringBuilder b=new StringBuilder();boolean q=false;for(int i=0;i<s.length();i++){char c=s.charAt(i);if(q){if(c=='"'){if(i+1<s.length()&&s.charAt(i+1)=='"'){b.append('"');i++;}else q=false;}else b.append(c);}else if(c=='"')q=true;else if(c==','){r.add(b.toString());b.setLength(0);}else b.append(c);}r.add(b.toString());return r;}
static String joinLine(List<String> f){List<String> o=new ArrayList<>();for(String x:f)o.add(x.contains(",")||x.contains("\\"")?"\\""+x.replace("\\"","\\"\\"")+"\\"":x);return String.join(",",o);}
static List<String> professorNames(List<String> ls){List<String> r=new ArrayList<>();for(String l:ls.subList(Math.min(1,ls.size()),ls.size())){List<String> f=splitLine(l);if(f.size()==2)r.add(f.get(0).trim()+" "+f.get(1).trim());}return r;}
static Map<String,List<String>> studentsByCourse(List<String> ls){Map<String,List<String>> m=new LinkedHashMap<>();for(String l:ls.subList(Math.min(1,ls.size()),ls.size())){List<String> f=splitLine(l);if(f.size()!=4)continue;List<String> st=new ArrayList<>();for(String s:f.get(3).split(","))if(!s.isBlank())st.add(s.trim());m.put(f.get(0),st);}return m;}}`,
    tests: [
      { name: L('Linie cu ghilimele', 'A quoted line'), show: 'splitLine(courses.csv, line 2)', want: '4: ' + jsSplit(COURSES_CSV[1]).join(' | '), run: (c) => eq(fieldsStr(c, c.call('splitLine', COURSES_CSV[1])), '4: ' + jsSplit(COURSES_CSV[1]).join(' | ')) },
      { name: L('professors.csv', 'professors.csv'), show: 'professorNames(professors.csv)', want: '[John Doe, Jane Smith, Robert Johnson]', run: (c) => eq(c.str(c.call('professorNames', c.list(PROF_CSV))), '[John Doe, Jane Smith, Robert Johnson]') },
      { name: L('courses.csv', 'courses.csv'), show: 'studentsByCourse(courses.csv) (sorted by course)', want: byCourseStr(jsByCourse(COURSES_CSV)), run: (c) => eq(byCourseStr(mapPairs(c, c.call('studentsByCourse', c.list(COURSES_CSV))) || []), byCourseStr(jsByCourse(COURSES_CSV))) },
      { name: L('Scriere înapoi', 'Writing back'), show: 'joinLine(splitLine(line)) for every line of courses.csv', want: 'all 7 lines identical', run: (c) => { const bad = COURSES_CSV.filter(l => c.call('joinLine', c.call('splitLine', l)) !== l); return { pass: bad.length === 0, got: bad.length ? bad[0] + ' → ' + c.call('joinLine', c.call('splitLine', bad[0])) : 'all 7 lines identical', want: 'all 7 lines identical' }; } },
    ],
    validators: [
      { name: L('Câmpuri goale', 'Empty fields'), run: (c) => eq(fieldsStr(c, c.call('splitLine', 'a,,b,')), '4: a |  | b | ') },
      { name: L('Linii greșite la profesori', 'Broken professor lines'), run: (c) => eq(c.str(c.call('professorNames', c.list(['firstName,lastName', 'Ana', '', 'Dan,Pop', 'x,y,z']))), '[Dan Pop]') },
      { name: L('Linii greșite la cursuri', 'Broken course lines'), run: (c) => { const ls = ['name,description,teacher,students', 'OOP,Objects,Ana Pop,"Ion Rusu"', 'Broken,line', 'Java,"Streams, records",Dan Pop,"A B, C D"']; return eq(byCourseStr(mapPairs(c, c.call('studentsByCourse', c.list(ls))) || []), byCourseStr(jsByCourse(ls))); } },
      { name: L('Doar antetul', 'Only the header'), run: (c) => eq(`${c.str(c.call('professorNames', c.list(PROF_CSV.slice(0, 1))))} ${c.str(c.call('studentsByCourse', c.list(COURSES_CSV.slice(0, 1))))}`, '[] {}') },
      { name: L('Ghilimele la început', 'Quotes at the start'), run: (c) => eq(fieldsStr(c, c.call('splitLine', '"Popescu, Ion",4321')), '2: Popescu, Ion | 4321') },
    ],
    bonus: [
      { league: 'silver', label: L('studentsByCourse păstrează ordinea din fișier', 'studentsByCourse keeps the file order'), check: (x) => x.extra.order === jsByCourse(COURSES_CSV).map(p => p[0]).join('|') },
      { league: 'gold', label: L('ghilimele dublate "" în interiorul unui câmp (RFC 4180)', 'doubled quotes "" inside a field (RFC 4180)'), check: (x) => x.extra.esc === 'a | say "hi" | b' && x.extra.escBack === 'a,"say ""hi""",b' },
      { league: 'legend', label: L('splitLine parcurge caracterele (fără split, expresii regulate)', 'splitLine walks the characters (no split, regular expressions)'), check: (x) => { const b = methodBody(x.code, 'splitLine'); return b.length > 0 && !/\.\s*(split|matches|replaceAll)\s*\(|Pattern\b/.test(b); } },
    ],
    probe: (c, extra) => {
      const I = c.I;
      const r = I.guard(() => I.callByName('studentsByCourse', [M.list(COURSES_CSV)]));
      extra.order = r.ok && r.value && r.value.entries ? r.value.entries(I).map(e => I.toStr(e.k)).join('|') : null;
      const s = I.guard(() => I.callByName('splitLine', ['a,"say ""hi""",b']));
      extra.esc = s.ok && s.value && s.value.a ? s.value.a.map(v => I.toStr(v)).join(' | ') : null;
      const j = s.ok ? I.guard(() => I.callByName('joinLine', [s.value])) : null;
      extra.escBack = j && j.ok ? j.value : null;
    },
    hints: [L('Parcurge linia caracter cu caracter și ține un <code>boolean inQuotes</code>: ghilimelele îl comută, iar virgula separă doar când e <code>false</code>.', 'Walk the line character by character with a <code>boolean inQuotes</code>: a quote toggles it, and a comma separates only when it is <code>false</code>.'),
      L('Un <code>LinkedHashMap</code> păstrează ordinea în care au fost adăugate cheile.', 'A <code>LinkedHashMap</code> keeps the keys in insertion order.')],
  });

  // ===== Labs 3–5 · Boss: the course manager project =====
  const BOSS_COURSES = [
    ['Introduction to Programming', 'Learn the basics of programming', ['John', 'Doe'], [['Alice', 'Johnson', 4321], ['Bob', 'Smith', 4322], ['Ana', 'Pop', 4321]]],
    ['Data Structures and Algorithms', 'Advanced algorithms and data structures', ['Jane', 'Smith'], [['Dan', 'Ionescu', 4322], ['Maria', 'Popa', 4321], ['Alice', 'Johnson', 4321]]],
    ['Web Development', 'Creating web applications', ['Robert', 'Johnson'], [['Ion', 'Rusu', 4323]]],
    ['Machine Learning', 'Fundamentals of machine learning', ['Susan', 'Brown'], []],
  ];
  const bossSetup = (c) => {
    const m = c.obj('CourseManager');
    const courses = BOSS_COURSES.map(([n, d, [pf, pl], st]) => { const co = c.obj('Course', n, d, c.obj('Professor', pf, pl)); st.forEach(s => c.inv(co, 'AddStudent', c.obj('Student', ...s))); c.inv(m, 'AddCourse', co); return co; });
    return { m, courses };
  };
  const sizeOf = (v) => v instanceof M.JSet ? v.m.size : v instanceof M.JList ? v.a.length : -1;
  const courseNames = (c, l) => l && l.a ? listStr(l.a.map(o => o && o.f ? c.str(o.f.name) : c.str(o))) : c.str(l);
  const groupsStr = (c, m) => m && m.entries ? '{' + m.entries(c.I).map(e => c.str(e.k) + '=' + (e.v && e.v.a ? listStr(e.v.a.map(s => s && s.f ? c.str(s.f.name) : c.str(s))) : c.str(e.v))).join(', ') + '}' : c.str(m);
  const sign = (v) => v < 0 ? -1 : v > 0 ? 1 : 0;
  const allCourseNames = (c, m) => courseNames(c, m.f.courses);
  C.push({
    id: 'boss', ch: 12, kind: 'tests', icon: 'crown', boss: true,
    src: L('Laboratoarele 3–5', 'Laboratories 3–5'),
    title: L('Boss: proiectul de laborator', 'Boss: the Lab Project'),
    blurb: L('Person, interfețele CourseOperations, Set, Comparable, excepții: proiectul din laboratoare.', 'Person, the CourseOperations interfaces, Set, Comparable, exceptions: the lab project.'),
    statement: L(
      `<p>Proiectul din Laboratoarele 3–5. Clasele și interfețele din carte sunt în codul de start (cu numele de metode cu majusculă, ca în laborator). Completează:</p><ul><li><b>Lab 3:</b> <code>Student</code> și <code>Professor</code> extind <code>Person</code>; <code>Course implements CourseOperations</code>, <code>CourseManager implements ManagerCourseOperations</code>. <code>UpdateStudent(s)</code> înlocuiește studentul cu același nume și prenume; <code>UpdateCourse(c)</code> din manager înlocuiește cursul cu același nume; <code>DeleteCourse(c)</code> îl șterge.</li><li><b>Lab 4:</b> studenții unui curs sunt un <code>Set&lt;Student&gt;</code>, unici după (name, surname, group): rescrie <code>equals</code> și <code>hashCode</code>. Ordinea naturală (<code>compareTo</code>): după nume, apoi prenume.</li></ul><pre>Course findCourse(String name) throws CourseNotFoundException   // Lab 4 Ex. 4 + Lab 5
Map&lt;Integer, List&lt;Student&gt;&gt; groupStudentsByGroup()   // Lab 4 Ex. 1: TreeMap; fiecare student o dată, liste sortate
List&lt;Course&gt; sortCourses(String by)    // Lab 4 Ex. 3: "name"; "professor" (name, apoi surname);
                                        // "students" (descrescător după număr, la egalitate după nume)</pre><p>Datele de test vin din <code>courses.csv</code>: patru cursuri, cu Alice Johnson înscrisă la două dintre ele.</p>`,
      `<p>The project from Laboratories 3–5. The book's classes and interfaces are in the starter code (with capitalized method names, as in the lab). Complete:</p><ul><li><b>Lab 3:</b> <code>Student</code> and <code>Professor</code> extend <code>Person</code>; <code>Course implements CourseOperations</code>, <code>CourseManager implements ManagerCourseOperations</code>. <code>UpdateStudent(s)</code> replaces the student with the same name and surname; the manager's <code>UpdateCourse(c)</code> replaces the course with the same name; <code>DeleteCourse(c)</code> removes it.</li><li><b>Lab 4:</b> the students of a course are a <code>Set&lt;Student&gt;</code>, unique by (name, surname, group): override <code>equals</code> and <code>hashCode</code>. The natural order (<code>compareTo</code>): by name, then surname.</li></ul><pre>Course findCourse(String name) throws CourseNotFoundException   // Lab 4 Ex. 4 + Lab 5
Map&lt;Integer, List&lt;Student&gt;&gt; groupStudentsByGroup()   // Lab 4 Ex. 1: a TreeMap; each student once, sorted lists
List&lt;Course&gt; sortCourses(String by)    // Lab 4 Ex. 3: "name"; "professor" (name, then surname);
                                        // "students" (descending by count, by name on ties)</pre><p>The test data comes from <code>courses.csv</code>: four courses, with Alice Johnson enrolled in two of them.</p>`),
    starter: `import java.util.*;

abstract class Person {
    String name;
    String surname;

    Person(String name, String surname) {
        this.name = name;
        this.surname = surname;
    }

    @Override
    public String toString() {
        return "Person{" + "name=" + name + ", surname=" + surname + '}';
    }
}

class Student extends Person implements Comparable<Student> {
    int group;

    Student(String name, String surname, int group) {
        super(name, surname);
        this.group = group;
    }

    // TODO Lab 4: equals, hashCode
    public int compareTo(Student other) {
        return 0; // TODO Lab 4 Ex. 2
    }
}

class Professor extends Person {
    Professor(String name, String surname) {
        super(name, surname);
    }
}

interface CourseOperations {
    public void UpdateProfessor(Professor p);
    public void AddStudent(Student student);
    public void RemoveStudent(Student student);
    public void UpdateStudent(Student student);
    public void UpdateCourse(String name, String description);
}

interface ManagerCourseOperations {
    public void AddCourse(Course course);
    public void UpdateCourse(Course course);
    public void DeleteCourse(Course course);
}

class CourseNotFoundException extends Exception {
    CourseNotFoundException(String message) {
        super(message);
    }
}

class Course implements CourseOperations {
    String name;
    String description;
    Professor teacher;
    Set<Student> students = new HashSet<>();

    Course(String name, String description, Professor teacher) {
        this.name = name;
        this.description = description;
        this.teacher = teacher;
    }

    public void UpdateProfessor(Professor p) { teacher = p; }
    public void AddStudent(Student student) { students.add(student); }
    public void RemoveStudent(Student student) { /* TODO */ }
    public void UpdateStudent(Student student) { /* TODO */ }
    public void UpdateCourse(String name, String description) { /* TODO */ }
}

class CourseManager implements ManagerCourseOperations {
    List<Course> courses = new ArrayList<>();

    public void AddCourse(Course course) { courses.add(course); }
    public void UpdateCourse(Course course) { /* TODO */ }
    public void DeleteCourse(Course course) { /* TODO */ }

    Course findCourse(String name) throws CourseNotFoundException {
        throw new CourseNotFoundException("Course not found: " + name); // TODO
    }

    Map<Integer, List<Student>> groupStudentsByGroup() {
        return new TreeMap<>(); // TODO Lab 4 Ex. 1
    }

    List<Course> sortCourses(String by) {
        return new ArrayList<>(courses); // TODO Lab 4 Ex. 3
    }
}

public class Main {
    public static void main(String[] args) {
        CourseManager manager = new CourseManager();
        Course c = new Course("Web Development", "Creating web applications", new Professor("Robert", "Johnson"));
        c.AddStudent(new Student("Ion", "Rusu", 4323));
        manager.AddCourse(c);
        try {
            System.out.println(manager.findCourse("Web Development").students);
        } catch (CourseNotFoundException e) {
            System.out.println(e.getMessage());
        }
    }
}
`,
    ref: `import java.util.*;import java.util.stream.*;
abstract class Person{String name,surname;Person(String n,String s){name=n;surname=s;}public String toString(){return "Person{name="+name+", surname="+surname+"}";}}
class Student extends Person implements Comparable<Student>{int group;Student(String n,String s,int g){super(n,s);group=g;}
public boolean equals(Object o){return o instanceof Student t&&name.equals(t.name)&&surname.equals(t.surname)&&group==t.group;}
public int hashCode(){return Objects.hash(name,surname,group);}
public int compareTo(Student o){return Comparator.comparing((Student x)->x.name).thenComparing(x->x.surname).compare(this,o);}}
class Professor extends Person{Professor(String n,String s){super(n,s);}}
interface CourseOperations{void UpdateProfessor(Professor p);void AddStudent(Student s);void RemoveStudent(Student s);void UpdateStudent(Student s);void UpdateCourse(String n,String d);}
interface ManagerCourseOperations{void AddCourse(Course c);void UpdateCourse(Course c);void DeleteCourse(Course c);}
class CourseNotFoundException extends Exception{CourseNotFoundException(String m){super(m);}}
class Course implements CourseOperations{String name,description;Professor teacher;Set<Student> students=new HashSet<>();Course(String n,String d,Professor t){name=n;description=d;teacher=t;}
public void UpdateProfessor(Professor p){teacher=p;}public void AddStudent(Student s){students.add(s);}public void RemoveStudent(Student s){students.remove(s);}
public void UpdateStudent(Student s){if(students.removeIf(x->x.name.equals(s.name)&&x.surname.equals(s.surname)))students.add(s);}
public void UpdateCourse(String n,String d){name=n;description=d;}}
class CourseManager implements ManagerCourseOperations{List<Course> courses=new ArrayList<>();
public void AddCourse(Course c){courses.add(c);}
public void UpdateCourse(Course c){courses.replaceAll(x->x.name.equals(c.name)?c:x);}
public void DeleteCourse(Course c){courses.removeIf(x->x.name.equals(c.name));}
Course findCourse(String n)throws CourseNotFoundException{return courses.stream().filter(x->x.name.equals(n)).findFirst().orElseThrow(()->new CourseNotFoundException("Course not found: "+n));}
Map<Integer,List<Student>> groupStudentsByGroup(){return courses.stream().flatMap(c->c.students.stream()).distinct().sorted().collect(Collectors.groupingBy(s->s.group,TreeMap::new,Collectors.toList()));}
List<Course> sortCourses(String by){Comparator<Course> k=switch(by){case "professor"->Comparator.comparing((Course c)->c.teacher.name).thenComparing(c->c.teacher.surname);case "students"->Comparator.comparing((Course c)->-c.students.size()).thenComparing(c->c.name);default->Comparator.comparing((Course c)->c.name);};return courses.stream().sorted(k).toList();}}`,
    tests: [
      { name: L('Lab 4: studenți unici', 'Lab 4: unique students'), show: 'AddStudent(Ana Pop 4321) ×2 (new objects), AddStudent(Ana Pop 4322) → students.size()', want: '2', run: (c) => { const co = c.obj('Course', 'OOP', 'Objects', c.obj('Professor', 'John', 'Doe')); [4321, 4321, 4322].forEach(g => c.inv(co, 'AddStudent', c.obj('Student', 'Ana', 'Pop', g))); return eq(sizeOf(co.f.students), 2); } },
      { name: L('Lab 4: ordinea naturală', 'Lab 4: natural ordering'), show: 'Ana.compareTo(Dan), Dan.compareTo(Ana), Ana Pop.compareTo(Ana Rusu), Ana Pop.compareTo(Ana Pop)', want: '-1, 1, -1, 0', run: (c) => { const s = (a, b) => c.obj('Student', a, b, 4321); const v = [[s('Ana', 'Pop'), s('Dan', 'Pop')], [s('Dan', 'Pop'), s('Ana', 'Pop')], [s('Ana', 'Pop'), s('Ana', 'Rusu')], [s('Ana', 'Pop'), s('Ana', 'Pop')]].map(([a, b]) => sign(c.inv(a, 'compareTo', b))); return eq(v.join(', '), '-1, 1, -1, 0'); } },
      { name: L('Căutare', 'Search'), show: 'findCourse("Web Development").teacher', want: 'Robert Johnson', run: (c) => { const { m } = bossSetup(c); const co = c.inv(m, 'findCourse', 'Web Development'); return eq(co && co.f ? `${c.str(co.f.teacher.f.name)} ${c.str(co.f.teacher.f.surname)}` : c.str(co), 'Robert Johnson'); } },
      { name: L('Lab 4 Ex. 1: pe grupe', 'Lab 4 Ex. 1: by group'), show: 'groupStudentsByGroup() (names)', want: '{4321=[Alice, Ana, Maria], 4322=[Bob, Dan], 4323=[Ion]}', run: (c) => { const { m } = bossSetup(c); const g = c.inv(m, 'groupStudentsByGroup'); c.bars = g && g.entries ? g.entries(c.I).map(e => [c.str(e.k), e.v && e.v.a ? e.v.a.length : 0]) : []; return eq(groupsStr(c, g), '{4321=[Alice, Ana, Maria], 4322=[Bob, Dan], 4323=[Ion]}'); } },
      { name: L('Lab 4 Ex. 3: după studenți', 'Lab 4 Ex. 3: by students'), show: 'sortCourses("students")', want: '[Data Structures and Algorithms, Introduction to Programming, Web Development, Machine Learning]', run: (c) => { const { m } = bossSetup(c); return eq(courseNames(c, c.inv(m, 'sortCourses', 'students')), '[Data Structures and Algorithms, Introduction to Programming, Web Development, Machine Learning]'); } },
    ],
    validators: [
      { name: L('Curs inexistent', 'Missing course'), run: (c) => { const { m } = bossSetup(c); c.expectThrow(() => c.I.call(m, 'findCourse', ['Chemistry']), 'CourseNotFoundException'); return { pass: true, got: 'CourseNotFoundException', want: 'CourseNotFoundException' }; } },
      { name: L('Sortare după nume și profesor', 'Sort by name and professor'), run: (c) => { const { m } = bossSetup(c); return eq(`${courseNames(c, c.inv(m, 'sortCourses', 'name'))} ${courseNames(c, c.inv(m, 'sortCourses', 'professor'))}`, '[Data Structures and Algorithms, Introduction to Programming, Machine Learning, Web Development] [Data Structures and Algorithms, Introduction to Programming, Web Development, Machine Learning]'); } },
      { name: L('UpdateCourse și DeleteCourse', 'UpdateCourse and DeleteCourse'), run: (c) => { const { m } = bossSetup(c); c.inv(m, 'UpdateCourse', c.obj('Course', 'Web Development', 'React and Spring', c.obj('Professor', 'Ana', 'Pop'))); c.inv(m, 'DeleteCourse', c.obj('Course', 'Machine Learning', '', c.obj('Professor', 'X', 'Y'))); const w = c.inv(m, 'findCourse', 'Web Development'); return eq(`${allCourseNames(c, m)} ${c.str(w.f.description)}`, '[Introduction to Programming, Data Structures and Algorithms, Web Development] React and Spring'); } },
      { name: L('RemoveStudent și UpdateStudent', 'RemoveStudent and UpdateStudent'), run: (c) => { const { courses, m } = bossSetup(c); c.inv(courses[0], 'RemoveStudent', c.obj('Student', 'Bob', 'Smith', 4322)); c.inv(courses[0], 'UpdateStudent', c.obj('Student', 'Ana', 'Pop', 4322)); return eq(`${sizeOf(courses[0].f.students)} ${groupsStr(c, c.inv(m, 'groupStudentsByGroup'))}`, '2 {4321=[Alice, Maria], 4322=[Ana, Dan], 4323=[Ion]}'); } },
      { name: L('UpdateProfessor și UpdateCourse(name, description)', 'UpdateProfessor and UpdateCourse(name, description)'), run: (c) => { const { courses } = bossSetup(c); c.inv(courses[3], 'UpdateProfessor', c.obj('Professor', 'Lisa', 'White')); c.inv(courses[3], 'UpdateCourse', 'Deep Learning', 'Neural networks'); const co = courses[3]; return eq(`${c.str(co.f.name)}, ${c.str(co.f.description)}, ${c.str(co.f.teacher.f.name)}`, 'Deep Learning, Neural networks, Lisa'); } },
      { name: L('Manager gol', 'An empty manager'), run: (c) => { const m = c.obj('CourseManager'); return eq(`${c.str(c.inv(m, 'groupStudentsByGroup'))} ${courseNames(c, c.inv(m, 'sortCourses', 'name'))}`, '{} []'); } },
    ],
    bonus: [
      { league: 'silver', label: L('Person este abstractă, iar Student și Professor o extind', 'Person is abstract, and Student and Professor extend it'), check: (x) => { const p = x.cls('Person'), s = x.cls('Student'), f = x.cls('Professor'); return !!(p && p.isAbstract && s && f && s.superclass === p && f.superclass === p); } },
      { league: 'gold', label: L('CourseNotFoundException este verificată', 'CourseNotFoundException is checked'), check: (x) => { const k = x.cls('CourseNotFoundException'); return !!(k && x.I.clsIsA(k, 'Exception') && !x.I.clsIsA(k, 'RuntimeException')); } },
      { league: 'legend', label: L('Lab 4 Ex. 6: Comparator.comparing și Collectors.groupingBy', 'Lab 4 Ex. 6: Comparator.comparing and Collectors.groupingBy'), check: (x) => { const s = codeOnly(x.code); return /Comparator\s*\.\s*comparing\w*\s*\(/.test(s) && /\bgroupingBy\s*\(/.test(s); } },
    ],
    hints: [L('<code>equals</code> și <code>hashCode</code> folosesc aceleași câmpuri: <code>Objects.hash(name, surname, group)</code>.', '<code>equals</code> and <code>hashCode</code> use the same fields: <code>Objects.hash(name, surname, group)</code>.'),
      L('Toți studenții, o singură dată: <code>courses.stream().flatMap(c -&gt; c.students.stream()).distinct().sorted()</code>, apoi <code>groupingBy(s -&gt; s.group, TreeMap::new, toList())</code>.', 'Every student once: <code>courses.stream().flatMap(c -&gt; c.students.stream()).distinct().sorted()</code>, then <code>groupingBy(s -&gt; s.group, TreeMap::new, toList())</code>.')],
  });

  // ---------- running ----------
  function runOne(ch, code, t) {
    const ctx = makeCtx(code, { maxSteps: 600000 });
    if (ctx.error) return { compile: ctx.error };
    try {
      const r = t.run(ctx);
      return { pass: !!r.pass, got: r.got === undefined ? '' : String(r.got), want: r.want === undefined ? '' : String(r.want), out: ctx.I.stdout() + ctx.I.stderr(), draw: ctx.draw, log: ctx.log, bars: ctx.bars, stackOf: ctx.stackOf, cells: ctx.cells };
    } catch (e) {
      if (e instanceof TestFail) return { pass: false, got: e.got !== undefined ? e.got : e.message, want: e.want !== undefined ? e.want : (t.want !== undefined ? t.want : ''), error: e.javaErr ? e.javaErr : null, errText: e.message, out: ctx.I.stdout() + ctx.I.stderr(), draw: ctx.draw, stackOf: ctx.stackOf, cells: ctx.cells, bars: ctx.bars };
      return { pass: false, got: 'internal error: ' + e.message, want: '', errText: String(e && e.stack) };
    }
  }
  function compileCheck(code) {
    const L0 = M.load(code, {});
    return L0.error ? M.formatError(L0.error, code) : null;
  }
  // Submit: visible tests + hidden validators + league
  function submit(ch, code) {
    const res = { tests: [], validators: [], size: codeSize(code), code };
    const ce = compileCheck(code);
    if (ce) { res.compile = ce; res.league = 'none'; return res; }
    if (ch.kind === 'robot') {
      res.tests = ch.maps.map(m => runRobot(code, m));
      res.validators = ch.hidden.map(m => runRobot(code, m));
      res.metric = [...res.tests, ...res.validators].reduce((s, r) => s + r.actions, 0);
    } else {
      res.tests = ch.tests.map(t => runOne(ch, code, t));
      res.validators = ch.validators.map(t => runOne(ch, code, t));
      res.metric = ch.metric && ch.metric.kind === 'chars' ? res.size : null;
    }
    const visOk = res.tests.every(t => t.pass !== false && t.ok !== false);
    const allOk = visOk && res.validators.every(t => t.pass !== false && t.ok !== false);
    const passed = [...res.tests, ...res.validators].filter(t => t.pass || t.ok).length;
    res.score = Math.round(100 * passed / (res.tests.length + res.validators.length));
    let league = visOk ? 'wood' : 'none';
    // static/structural context for bonus checks
    const ctx = makeCtx(code, {});
    const extra = {};
    if (!ctx.error && ch.probe) { try { ch.probe(ctx, extra); } catch (e) { } }
    const x = { code, size: res.size, metric: res.metric, extra, cls: (n) => ctx.I && ctx.I.classes.get(n), I: ctx.I };
    res.gate = ch.gate ? ch.gate.check(x) : true;
    if (allOk && res.gate) {
      league = 'bronze';
      for (const lg of ['silver', 'gold', 'legend']) {
        const checks = ch.bonus.filter(b => b.league === lg);
        if (checks.every(b => { try { return b.check(x); } catch (e) { return false; } })) league = lg; else break;
      }
    }
    res.bonusState = ch.bonus.map(b => { try { return b.check(x); } catch (e) { return false; } });
    res.league = league;
    return res;
  }
  return { challenges: C, LEAGUES, LEAGUE_NAME, LEAGUE_XP, runOne, runRobot, submit, compileCheck, codeSize, hasLoop, parseMap, Robot, ROBOT_ORDER: ORDER, L };
})();
if (typeof module !== 'undefined') module.exports = Arena;
