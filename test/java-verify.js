// Runs each challenge's reference solution on the real JDK with Java versions of the test calls,
// and checks that Java prints exactly what the arena expects (the `want` of each visible test,
// or an explicit expected value for validators).
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const Arena = require('../src/challenges.js');
const byId = Object.fromEntries(Arena.challenges.map(c => [c.id, c]));
const want = (id, i) => String(byId[id].tests[i].want);
const J = (s) => JSON.stringify(s); // Java string literal (ASCII-safe enough for these tests)

// [challenge id, extra helper code, [[java expression, expected], ...]]
const CHECKS = [
  ['password', '', [['Main.isValid("Java2026x")', 'true'], ['Main.isValid("java2026") + ", " + Main.check("java2026")', want('password', 1)], ['Main.check("Ab1")', 'too short'], ['Main.check("ABCDEFG1")', 'no lowercase'], ['Main.isValid("Ștefan2026")', 'true']]],
  ['arrays', '', [['Main.commonElements(new int[]{12, 54, 2, 78, 36, 22, 92}, new int[]{33, 6, 19, 86, 54, 44, 20, 78})', '2'], ['Main.isPalindrome(new int[]{23, 56, 79, 61, 34, 61, 79, 56, 23})', 'true'], ['java.util.Arrays.toString(Main.columnSums(new int[][]{{1, 1, 2}, {5, 0, 0}, {2, 3, 3}}))', '[8, 4, 5]'], ['Main.commonElements(new int[]{1, 1, 2, 2}, new int[]{1, 3, 2})', '2']]],
  ['strings', 'static String[] NOW = {"Now", "is", "the", "time", "for", "all", "good", "men", "to", "come", "to", "the", "aid", "of", "their", "country"};', [['java.util.Arrays.toString(Main.sortWords(NOW))', want('strings', 0)], ['Main.joinWords(NOW)', want('strings', 1)], ['java.util.Arrays.toString(Main.sortWords(new String[]{"banana", "Apple", "apple", "Banana"}))', '[Apple, Banana, apple, banana]']]],
  ['vehicles', '', [['new Car("Toyota", "Corolla", 2025, false).startEngine()', want('vehicles', 0)], ['new Car("Mazda", "MX-5", 2024, true).startEngine(true)', want('vehicles', 1)], ['new Car("Porsche", "911", 2026, true).toString()', want('vehicles', 2)]]],
  ['shapes', 'static Shape[] demo() { return new Shape[]{new Circle(2.0), new Rectangle(1.0, 3.0), new Rectangle(4.0, 2.0), new Circle(5.0)}; }', [['new Circle(2.0).category + ", " + new Circle(2.0).area() + ", " + new Circle(2.0).perimeter()', want('shapes', 0)], ['new Square(4.0).category + ", " + new Square(4.0).area() + ", " + new Square(4.0).perimeter()', want('shapes', 2)], ['String.valueOf(Main.totalArea(demo()))', want('shapes', 3)]]],
  ['dynstack', 'static DynStack filled() { DynStack s = new DynStack(2); for (int x : new int[]{2, 5, 3, 7, 6, 1}) s.push(x); return s; }', [['filled().toString()', want('dynstack', 0)], ['"" + ((java.util.function.Supplier<String>) () -> { DynStack s = filled(); int a = s.pop(), b = s.pop(); return a + ", " + b + ", " + s; }).get()', want('dynstack', 1)]]],
  ['words', 'static String T = ' + J("Until recently, the prevailing view assumed lorem ipsum was born as a nonsense text. It's not Latin, though it looks like it, and it actually says nothing. Its words loosely approximate the frequency with which letters occur in English, which is why at a glance it looks pretty real.") + ';', [['Main.reverseAlphabetical(Main.frequencies(Main.words(T))).toString()', want('words', 2)], ['Main.byFrequency(Main.frequencies(Main.words(T))).toString()', want('words', 3)], ['Main.positions(Main.words(T), "which").toString()', '[34, 39]'], ['Main.words("\\"Java,\\" she said -- \\"is fun!\\"").toString()', '[java, she, said, is, fun]']]],
  ['generics', '', [['PairUtil.minmax(new Integer[]{5, 3, 9, 1}).toString()', '(1, 9)'], ['String.valueOf(Searcher.search(new String[]{"Now", "is", "the", "time"}, "the"))', '2'], ['new PairRecord<>(1, 2).swap().toString()', want('generics', 3)], ['PairUtil.minmax(new String[]{"Vasile", "Radu", "Mircea", "Ion", "Andrei"}).toString()', '(Andrei, Vasile)']]],
  ['exceptions', 'static String t(String s) { try { return "" + Main.parseGrade(s); } catch (InvalidGradeException e) { return "InvalidGradeException: " + e.getMessage(); } }', [['t("seven")', want('exceptions', 1)], ['t("11")', want('exceptions', 2)], ['t(null)', 'InvalidGradeException: Grade is not a number: null'], ['String.valueOf(Main.average(new String[]{"10", "x", "8"}))', '9.0'], ['Main.report(new String[]{"5", "five", "0", " 7"})', '2 valid, 2 invalid']]],
  ['points', 'static java.util.List<Point> book() { return java.util.List.of(new Point(2, 3, 7), new Point(-1, 3, 4), new Point(5, 4, 0), new Point(4, -2, 6)); }', [['Main.toCsv(book()).replace("\\n", "\\\\n")', want('points', 0)], ['Main.insertAfter(Main.toCsv(book()), new Point(5, 4, 0), new Point(3, -6, 2)).replace("\\n", "\\\\n")', want('points', 3)], ['Main.fromCsv("x,y,z\\n1,2,3\\n\\noops\\n4,five,6\\n7, 8, 9\\n").toString()', '[Point[x=1, y=2, z=3], Point[x=7, y=8, z=9]]']]],
  ['scores', 'static java.util.Map<String, Integer> sc() { java.util.Map<String, Integer> m = new java.util.HashMap<>(); m.put("Ana", 95); m.put("Bogdan", 78); m.put("Carmen", 88); m.put("Dan", 95); m.put("Eva", 67); return m; } static java.util.TreeMap<String, String> bk() { java.util.TreeMap<String, String> m = new java.util.TreeMap<>(); m.put("The Hobbit", "J.R.R. Tolkien"); m.put("Dune", "Frank Herbert"); m.put("Ion", "Liviu Rebreanu"); m.put("Moara cu noroc", "Ioan Slavici"); m.put("Clean Code", "Robert C. Martin"); return m; }', [['Main.topStudent(sc())', 'Ana'], ['Main.byScoreDesc(sc()).toString()', want('scores', 1)], ['Main.titles(bk())', want('scores', 2)], ['Main.firstAuthor(bk())', want('scores', 3)]]],
  ['patterns', '', [['String.valueOf(Main.area(new Triangle(3, 4)))', '6.0'], ['Main.describe(new Circle(1)) + " | " + Main.describe(new Rectangle(2, 2)) + " | " + Main.describe(new Rectangle(2, 3))', want('patterns', 1)], ['Main.kind(new Circle(5)) + " | " + Main.kind(new Rectangle(12, 1)) + " | " + Main.kind(new Rectangle(3, 9)) + " | " + Main.kind(new Triangle(2, 2))', want('patterns', 2)], ['Main.describe(new Triangle(3, 4))', 'triangle b=3.0 h=4.0']]],
  ['records', '', [['new Student(" Ana ", "Pop", 4321).toString()', want('records', 0)], ['Main.calculate(7, \'/\', 2) + ", " + Main.calculate(6, \'*\', 7)', want('records', 3)], ['Main.calculate(7, \'+\', 2) + ", " + Main.calculate(7, \'-\', 2) + ", " + Main.calculate(7, \'%\', 2)', '9.0, 5.0, 1.0']]],
  ['streams', 'static java.util.List<Student> st() { return java.util.List.of(new Student("Ana", "Pop", 4321), new Student("Dan", "Ionescu", 4322), new Student("Maria", "Popa", 4321), new Student("Ion", "Rusu", 4323), new Student("Alice", "Johnson", 4321), new Student("Bob", "Smith", 4322)); }', [['Main.countByGroup(st()).toString()', '{4321=3, 4322=2, 4323=1}'], ['Main.sortedNames(st())', want('streams', 1)], ['String.valueOf(Main.largestGroup(st()))', '4321'], ['String.valueOf(Main.largestGroup(java.util.List.of(new Student("A", "X", 4400), new Student("B", "Y", 4300), new Student("C", "Z", 4400), new Student("D", "W", 4300))))', '4300'], ['Main.namesInGroup(st(), 4321).toString()', want('streams', 3)]]],
  ['csv', 'static String L1 = ' + J('Introduction to Programming,Learn the basics of programming,John Doe,"Alice Johnson, Bob Smith, Carol Brown"') + ';', [['CSVManager.splitLine(L1).size() + ": " + String.join(" | ", CSVManager.splitLine(L1))', want('csv', 0)], ['CSVManager.joinLine(CSVManager.splitLine(L1)).equals(L1) + ""', 'true'], ['String.join(" | ", CSVManager.splitLine("a,\\"say \\"\\"hi\\"\\"\\",b"))', 'a | say "hi" | b']]],
  ['boss', `static CourseManager setup() {
    CourseManager m = new CourseManager();
    Object[][] data = {
      {"Introduction to Programming", "Learn the basics of programming", "John", "Doe", new Object[][]{{"Alice", "Johnson", 4321}, {"Bob", "Smith", 4322}, {"Ana", "Pop", 4321}}},
      {"Data Structures and Algorithms", "Advanced algorithms and data structures", "Jane", "Smith", new Object[][]{{"Dan", "Ionescu", 4322}, {"Maria", "Popa", 4321}, {"Alice", "Johnson", 4321}}},
      {"Web Development", "Creating web applications", "Robert", "Johnson", new Object[][]{{"Ion", "Rusu", 4323}}},
      {"Machine Learning", "Fundamentals of machine learning", "Susan", "Brown", new Object[][]{}}};
    for (Object[] d : data) {
      Course c = new Course((String) d[0], (String) d[1], new Professor((String) d[2], (String) d[3]));
      for (Object[] s : (Object[][]) d[4]) c.AddStudent(new Student((String) s[0], (String) s[1], (Integer) s[2]));
      m.AddCourse(c);
    }
    return m;
  }
  static String names(java.util.List<Course> l) { return l.stream().map(c -> c.name).toList().toString(); }
  static String groups(java.util.Map<Integer, java.util.List<Student>> g) { StringBuilder b = new StringBuilder("{"); g.forEach((k, v) -> b.append(b.length() > 1 ? ", " : "").append(k).append("=").append(v.stream().map(s -> s.name).toList())); return b.append("}").toString(); }`,
  [['groups(setup().groupStudentsByGroup())', want('boss', 3)], ['names(setup().sortCourses("students"))', want('boss', 4)], ['names(setup().sortCourses("name")) + " " + names(setup().sortCourses("professor"))', '[Data Structures and Algorithms, Introduction to Programming, Machine Learning, Web Development] [Data Structures and Algorithms, Introduction to Programming, Web Development, Machine Learning]']]],
];

let bad = 0;
for (const [id, helpers, checks] of CHECKS) {
  const ch = byId[id];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jver-'));
  const body = checks.map(([e], i) => `    System.out.println("@@${i}=" + (${e}));`).join('\n');
  const src = ch.ref + `\nclass Check {\n  ${helpers}\n  public static void main(String[] args) throws Exception {\n${body}\n  }\n}\n`;
  fs.writeFileSync(path.join(dir, 'Main.java'), src);
  const c = spawnSync('javac', ['--enable-preview', '--release', '21', '-Xlint:-preview', '-encoding', 'UTF-8', '-d', dir, path.join(dir, 'Main.java')], { encoding: 'utf8' });
  if (c.status !== 0) { bad++; console.log(`✗ ${id}: javac\n${c.stderr}`); continue; }
  const r = spawnSync('java', ['--enable-preview', '-Dstdout.encoding=UTF-8', '-cp', dir, 'Check'], { encoding: 'utf8' });
  const got = {}; (r.stdout || '').split('\n').forEach(l => { const m = /^@@(\d+)=([\s\S]*)$/.exec(l); if (m) got[m[1]] = m[2]; });
  checks.forEach(([e, w], i) => {
    if (got[i] === w) console.log(`✓ ${id} #${i}`);
    else { bad++; console.log(`✗ ${id} #${i}: ${e}\n    java: ${got[i]}\n    want: ${w}${r.stderr ? '\n    ' + r.stderr.split('\n').filter(l => !/^Picked up/.test(l)).join('\n    ') : ''}`); }
  });
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(bad ? `\n${bad} mismatches` : '\nall expected values confirmed by the JDK');
process.exitCode = bad ? 1 : 0;
