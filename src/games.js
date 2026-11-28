// ===== Java Arena: mini-game content =====
const Games = (() => {
  const L = (ro, en) => ({ ro, en });
  // ---------- "What does it print?" ----------
  // answers are computed live by the in-browser JVM (and were checked against JDK 21)
  const PREDICT = [
    { ch: 3, src: L('Cap. 3 · Operatori', 'Ch. 3 · Operators'), code: `int x = 7 / 2;
double y = 7 / 2;
System.out.println(x + " " + y);`, wrong: ['3.5 3.5', '3 3.5', '4 4.0'],
      why: L('<code>7 / 2</code> e împărțire întreagă (3). Abia apoi rezultatul 3 se convertește la <code>double</code>: 3.0.', '<code>7 / 2</code> is integer division (3). Only then is 3 widened to <code>double</code>: 3.0.') },
    { ch: 3, src: L('Cap. 3 · Șiruri de caractere', 'Ch. 3 · Strings'), code: `System.out.println(1 + 2 + "3" + 4 + 5);`, wrong: ['12345', '15', '339'],
      why: L('Evaluare de la stânga la dreapta: 1 + 2 = 3, apoi totul devine <code>String</code>: "3" + "3" + "4" + "5".', 'Left to right: 1 + 2 = 3, then everything becomes a <code>String</code>: "3" + "3" + "4" + "5".') },
    { ch: 3, src: L('Cap. 3 · Tipuri de date primitive', 'Ch. 3 · Primitive data types'), code: `int big = Integer.MAX_VALUE;
big = big + 1;
System.out.println(big);`, wrong: ['2147483648', '0', 'ArithmeticException'],
      why: L('Depășire: un <code>int</code> are 32 de biți, așa că valoarea „se întoarce” la cea mai mică valoare.', 'Overflow: an <code>int</code> has 32 bits, so the value wraps around to the smallest one.') },
    { ch: 3, src: L('Cap. 3 · Tipuri de date primitive', 'Ch. 3 · Primitive data types'), code: `System.out.println(0.1 + 0.2 == 0.3);`, wrong: ['true', '0.3', '0.30000000000000004'],
      why: L('0.1 și 0.2 nu au reprezentare binară exactă; suma este 0.30000000000000004.', '0.1 and 0.2 have no exact binary form; the sum is 0.30000000000000004.') },
    { ch: 3, src: L('Cap. 3 · Imutabilitatea șirurilor', 'Ch. 3 · Immutability of strings'), code: `String immutable = "Original";
String modified = immutable.replace('i', 'o');
System.out.println(immutable + " " + modified);`, wrong: ['Oroginal Oroginal', 'Original Original', 'Orogonal Orogonal'],
      why: L('Exemplul din carte: <code>replace()</code> întoarce un șir nou; originalul rămâne neschimbat.', 'The book\'s example: <code>replace()</code> returns a new string; the original stays unchanged.') },
    { ch: 3, src: L('Cap. 3 · Metodele clasei String', 'Ch. 3 · String methods'), code: `String sentence = "Look for the letter o.";
System.out.println(sentence.indexOf('o') + " " + sentence.indexOf("letter") + " " + sentence.indexOf('x'));`, wrong: ['2 14 0', '1 14 -1', '0 13 -1'],
      why: L('Indicii încep de la 0: primul <code>o</code> e pe poziția 1, <code>"letter"</code> începe la 13, iar un caracter absent dă -1.', 'Indexes start at 0: the first <code>o</code> is at position 1, <code>"letter"</code> starts at 13, and a missing character gives -1.') },
    { ch: 3, src: L('Cap. 3 · Instrucțiunea break (BreakSample)', 'Ch. 3 · The break statement (BreakSample)'), code: `int num = 10;
for (int i = 0; ; i++) {
    if (i >= num) break;
    System.out.print(i + " ");
}
System.out.println("The loop is over.");`, wrong: ['0 1 2 3 4 5 6 7 8 9 10 The loop is over.', '1 2 3 4 5 6 7 8 9 10 The loop is over.', 'The loop is over.'],
      why: L('Bucla nu are condiție de continuare; iese prin <code>break</code> când <code>i</code> ajunge la 10, înainte de afișare.', 'The loop has no continuation condition; it leaves through <code>break</code> when <code>i</code> reaches 10, before printing.') },
    { ch: 4, src: L('Cap. 4 · Cuvântul cheie this', 'Ch. 4 · The this keyword'), code: `class Box {
    int v;
    Box(int v) { v = v; }
}
System.out.println(new Box(5).v);`, wrong: ['5', 'null', 'compile error'],
      why: L('Parametrul <code>v</code> ascunde câmpul. <code>v = v</code> se atribuie lui însuși; câmpul rămâne 0. Corect: <code>this.v = v</code>.', 'The parameter <code>v</code> shadows the field. <code>v = v</code> assigns it to itself; the field stays 0. Fix: <code>this.v = v</code>.') },
    { ch: 4, src: L('Cap. 4 · Membri statici', 'Ch. 4 · Static members'), code: `class Counter {
    static int total = 0;
    int mine = 0;
    void inc() { total++; mine++; }
}
Counter a = new Counter(), b = new Counter();
a.inc(); a.inc(); b.inc();
System.out.println(a.mine + " " + b.mine + " " + Counter.total);`, wrong: ['2 1 2', '3 3 3', '2 1 1'],
      why: L('Un câmp <code>static</code> e unul singur pentru toată clasa; fiecare obiect are propriul <code>mine</code>.', 'A <code>static</code> field is shared by the whole class; each object has its own <code>mine</code>.') },
    { ch: 4, src: L('Cap. 4 · Moștenire și polimorfism', 'Ch. 4 · Inheritance and polymorphism'), code: `class A {
    String who() { return "A"; }
    String hi() { return "hi from " + who(); }
}
class B extends A {
    String who() { return "B"; }
}
A x = new B();
System.out.println(x.hi());`, wrong: ['hi from A', 'hi from AB', 'compile error'],
      why: L('Polimorfism: <code>who()</code> se alege după tipul real al obiectului (<code>B</code>), chiar dacă e apelat din <code>A</code>.', 'Polymorphism: <code>who()</code> is chosen by the object\'s real type (<code>B</code>), even when called from <code>A</code>.') },
    { ch: 4, src: L('Cap. 4 · Constructori și moștenire', 'Ch. 4 · Constructors and inheritance'), code: `class P { P() { System.out.print("P"); } }
class C extends P { C() { System.out.print("C"); } }
new C();
new C();`, wrong: ['CPCP', 'CC', 'PPCC'],
      why: L('Constructorul clasei de bază rulează primul (un <code>super()</code> implicit).', 'The base class constructor runs first (an implicit <code>super()</code>).') },
    { ch: 4, src: L('Cap. 4 · Suprascrierea metodelor (DemoOverride)', 'Ch. 4 · Method overriding (DemoOverride)'), code: `class A {
    int i, j;
    A(int a, int b) { i = a; j = b; }
    void show() { System.out.println("i and j: " + i + " " + j); }
}
class B extends A {
    int k;
    B(int a, int b, int c) { super(a, b); k = c; }
    @Override
    void show() { System.out.println("k: " + k); }
}
B subOb = new B(1, 2, 3);
subOb.show();`, wrong: ['i and j: 1 2', 'i and j: 1 2\nk: 3', 'k: 0'],
      why: L('<code>show()</code> din <code>B</code> o ascunde pe cea din <code>A</code>. Pentru ambele, <code>B.show()</code> ar trebui să apeleze <code>super.show()</code>.', '<code>show()</code> in <code>B</code> overrides the one in <code>A</code>. To print both, <code>B.show()</code> would have to call <code>super.show()</code>.') },
    { ch: 5, src: L('Cap. 5 · Interfețe și variabile (IConst)', 'Ch. 5 · Interfaces and variables (IConst)'), code: `interface IConst {
    int MIN = 0;
    int MAX = 10;
    String ERRORMSG = "Limit Error";
}
int[] nums = new int[IConst.MAX];
for (int i = IConst.MIN; i < 11; i++) {
    if (i >= IConst.MAX) System.out.println(IConst.ERRORMSG);
    else { nums[i] = i; System.out.print(nums[i] + " "); }
}`, wrong: ['0 1 2 3 4 5 6 7 8 9 10 ', '1 2 3 4 5 6 7 8 9 10 Limit Error', 'ArrayIndexOutOfBoundsException'],
      why: L('Variabilele unei interfețe sunt constante <code>public static final</code>. La <code>i = 10</code>, <code>if</code>-ul evită indexul invalid și afișează mesajul.', 'The variables of an interface are <code>public static final</code> constants. At <code>i = 10</code>, the <code>if</code> avoids the bad index and prints the message.') },
    { ch: 6, src: L('Cap. 6 · ArrayList', 'Ch. 6 · ArrayList'), code: `List<Integer> l = new ArrayList<>(List.of(10, 20, 30));
l.remove(1);
System.out.println(l);`, wrong: ['[20, 30]', '[10, 20, 30]', '[10, 20]'],
      why: L('<code>remove(int)</code> elimină după <b>index</b>. Pentru valoare: <code>l.remove(Integer.valueOf(1))</code>.', '<code>remove(int)</code> removes by <b>index</b>. By value: <code>l.remove(Integer.valueOf(1))</code>.') },
    { ch: 6, src: L('Cap. 6 · Cozi și Deque', 'Ch. 6 · Queues and Deques'), code: `Deque<Integer> d = new ArrayDeque<>();
d.push(1);
d.push(2);
d.offer(3);
System.out.println(d.pop() + " " + d);`, wrong: ['3 [2, 1]', '1 [2, 3]', '2 [3, 1]'],
      why: L('<code>push</code> pune la început (stivă), <code>offer</code> la sfârșit (coadă): [2, 1, 3]; <code>pop</code> scoate 2.', '<code>push</code> adds at the front (stack), <code>offer</code> at the end (queue): [2, 1, 3]; <code>pop</code> removes 2.') },
    { ch: 6, src: L('Cap. 6 · Colecții secvențiale', 'Ch. 6 · Sequenced collections'), code: `List<String> list = new ArrayList<>(List.of("a", "b", "c"));
list.addFirst("z");
System.out.println(list.getLast() + " " + list.reversed());`, wrong: ['z [z, c, b, a]', 'c [z, a, b, c]', 'a [c, b, a, z]'],
      why: L('Java 21: <code>addFirst</code> pune la început, <code>getLast</code> dă ultimul element, iar <code>reversed()</code> întoarce o vedere inversată.', 'Java 21: <code>addFirst</code> adds at the front, <code>getLast</code> gives the last element, and <code>reversed()</code> returns a reversed view.') },
    { ch: 7, src: L('Cap. 7 · try, catch, finally', 'Ch. 7 · try, catch, finally'), code: `static int f() {
    try { return 1; }
    finally { System.out.print("F"); }
}
System.out.println(f());`, wrong: ['1F', '1', 'F'],
      why: L('<code>finally</code> rulează înainte ca metoda să se întoarcă efectiv, deci „F” apare înaintea lui 1.', '<code>finally</code> runs before the method actually returns, so "F" is printed before 1.') },
    { ch: 7, src: L('Cap. 7 · try, catch, finally', 'Ch. 7 · try, catch, finally'), code: `try {
    System.out.print("a");
    int[] v = new int[2];
    v[2] = 1;
    System.out.print("b");
} catch (ArrayIndexOutOfBoundsException e) {
    System.out.print("c");
} finally {
    System.out.print("d");
}
System.out.println("e");`, wrong: ['abcde', 'acd', 'ade'],
      why: L('Indicii merg de la 0 la 1, deci <code>v[2]</code> aruncă excepția; „b” nu se mai execută.', 'Indexes go from 0 to 1, so <code>v[2]</code> throws; "b" never runs.') },
    { ch: 7, src: L('Cap. 7 · Exemplul Exc2', 'Ch. 7 · The Exc2 example'), code: `int d, a;
try {
    d = 0;
    a = 42 / d;
    System.out.println("This will not be printed.");
} catch (ArithmeticException e) {
    System.out.println("Division by zero.");
}
System.out.println("After catch statement.");`, wrong: ['Division by zero.', 'This will not be printed.\nAfter catch statement.', 'Infinity\nAfter catch statement.'],
      why: L('Împărțirea întreagă la zero aruncă <code>ArithmeticException</code>; restul blocului <code>try</code> se sare, iar programul continuă după <code>catch</code>.', 'Integer division by zero throws <code>ArithmeticException</code>; the rest of the <code>try</code> block is skipped, and the program carries on after the <code>catch</code>.') },
    { ch: 7, src: L('Cap. 7 · Mai multe blocuri catch (MultipleCatches)', 'Ch. 7 · Multiple catch blocks (MultipleCatches)'), code: `try {
    int a = args.length;
    System.out.println("a = " + a);
    int b = 42 / a;
    int c[] = { 1 };
    c[42] = 99;
} catch (ArithmeticException e) {
    System.out.println("Divide by 0: " + e);
} catch (ArrayIndexOutOfBoundsException e) {
    System.out.println("Array index oob: " + e);
}
System.out.println("After try/catch blocks.");`, wrong: ['a = 0\nArray index oob: java.lang.ArrayIndexOutOfBoundsException: Index 42 out of bounds for length 1\nAfter try/catch blocks.', 'a = 0\nDivide by 0: java.lang.ArithmeticException: / by zero\nArray index oob: java.lang.ArrayIndexOutOfBoundsException: Index 42 out of bounds for length 1\nAfter try/catch blocks.', 'a = 1\nArray index oob: java.lang.ArrayIndexOutOfBoundsException: Index 42 out of bounds for length 1\nAfter try/catch blocks.'],
      why: L('Fără argumente, <code>a = 0</code>; prima excepție (împărțirea la zero) oprește blocul <code>try</code>, deci <code>c[42]</code> nu mai ajunge să ruleze.', 'With no arguments, <code>a = 0</code>; the first exception (the division by zero) ends the <code>try</code> block, so <code>c[42]</code> never runs.') },
    { ch: 7, src: L('Cap. 7 · Aruncarea excepțiilor (ThrowDemo)', 'Ch. 7 · Throwing exceptions (ThrowDemo)'), code: `static void demoproc() {
    try {
        throw new NullPointerException("demo");
    } catch (NullPointerException e) {
        System.out.println("Caught inside demoproc.");
        throw e; // rethrow the exception
    }
}
try {
    demoproc();
} catch (NullPointerException e) {
    System.out.println("Recaught: " + e);
}`, wrong: ['Caught inside demoproc.', 'Recaught: java.lang.NullPointerException: demo', 'Caught inside demoproc.\nRecaught: demo'],
      why: L('Excepția e prinsă în <code>demoproc</code>, aruncată din nou cu <code>throw e</code> și prinsă a doua oară în <code>main</code>. <code>toString()</code> include clasa și mesajul.', 'The exception is caught in <code>demoproc</code>, rethrown with <code>throw e</code> and caught again in <code>main</code>. Its <code>toString()</code> includes the class and the message.') },
    { ch: 7, src: L('Cap. 7 · Expresii lambda', 'Ch. 7 · Lambda expressions'), code: `Predicate<Integer> isEven = number -> number % 2 == 0;
System.out.println(isEven.test(10) + " " + isEven.negate().test(10) + " " + isEven.test(7));`, wrong: ['true true false', 'false true true', 'true false true'],
      why: L('<code>Predicate</code> este o interfață funcțională; <code>negate()</code> construiește predicatul opus.', '<code>Predicate</code> is a functional interface; <code>negate()</code> builds the opposite predicate.') },
    { ch: 7, src: L('Cap. 7 · Lambda și stream-uri', 'Ch. 7 · Lambdas and streams'), code: `List<Integer> numbers = List.of(1, 2, 3, 4, 5, 6);
System.out.println(numbers.stream().filter(n -> n % 2 == 0).map(n -> n * n).toList());`, wrong: ['[1, 9, 25]', '[2, 4, 6]', '[4, 16, 36, 1, 9, 25]'],
      why: L('Se păstrează numerele pare (2, 4, 6), apoi fiecare se ridică la pătrat.', 'The even numbers are kept (2, 4, 6), then each one is squared.') },
    { ch: 8, src: L('Cap. 8 · TreeSet', 'Ch. 8 · TreeSet'), code: `Set<String> s = new TreeSet<>(List.of("pear", "Apple", "banana", "apple"));
System.out.println(s);`, wrong: ['[apple, Apple, banana, pear]', '[Apple, banana, pear]', '[pear, Apple, banana, apple]'],
      why: L('<code>TreeSet</code> sortează natural; majusculele (65–90) vin înaintea minusculelor (97–122).', '<code>TreeSet</code> sorts naturally; uppercase letters (65–90) come before lowercase (97–122).') },
    { ch: 8, src: L('Cap. 8 · Metodele interfeței Map', 'Ch. 8 · Map methods'), code: `Map<String, Integer> m = new HashMap<>();
m.put("a", 1);
m.put("a", 2);
m.merge("b", 5, Integer::sum);
m.merge("a", 5, Integer::sum);
System.out.println(m);`, wrong: ['{a=2, b=5}', '{a=1, a=2, b=5}', '{a=8, b=5}'],
      why: L('A doua <code>put</code> înlocuiește valoarea; <code>merge</code> adună la valoarea existentă: 2 + 5.', 'The second <code>put</code> replaces the value; <code>merge</code> adds to the existing one: 2 + 5.') },
    { ch: 8, src: L('Cap. 8 · TreeSet cu Comparator', 'Ch. 8 · TreeSet with a Comparator'), code: `TreeSet<String> names = new TreeSet<>(Comparator.reverseOrder());
names.addAll(List.of("Ion", "Vasile", "Andrei", "Radu", "Mircea"));
System.out.println(names.first() + " " + names);`, wrong: ['Andrei [Andrei, Ion, Mircea, Radu, Vasile]', 'Ion [Ion, Vasile, Andrei, Radu, Mircea]', 'Vasile [Andrei, Ion, Mircea, Radu, Vasile]'],
      why: L('Comparatorul dat la construcție inversează ordinea naturală, deci primul element este cel mai mare alfabetic.', 'The comparator given to the constructor reverses the natural order, so the first element is the alphabetically largest.') },
    { ch: 8, src: L('Cap. 8 · computeIfAbsent și getOrDefault', 'Ch. 8 · computeIfAbsent and getOrDefault'), code: `Map<String, List<String>> studentsByCourse = new HashMap<>();
studentsByCourse.computeIfAbsent("Java", k -> new ArrayList<>()).add("Ana");
studentsByCourse.computeIfAbsent("Java", k -> new ArrayList<>()).add("Dan");
System.out.println(studentsByCourse + " " + studentsByCourse.getOrDefault("C++", List.of()));`, wrong: ['{Java=[Dan]} []', '{Java=[Ana, Dan]} null', '{Java=[Ana], Java=[Dan]} []'],
      why: L('Exemplul din carte: lista se creează doar la prima apariție a cheii, apoi se refolosește; <code>getOrDefault</code> evită <code>null</code>.', 'The book\'s example: the list is created only the first time the key appears, then reused; <code>getOrDefault</code> avoids <code>null</code>.') },
    { ch: 9, src: L('Cap. 9 · Streams API', 'Ch. 9 · The Streams API'), code: `System.out.println(Stream.of(5, 3, 8, 1)
    .filter(x -> x > 2)
    .map(x -> x * 10)
    .sorted()
    .toList());`, wrong: ['[50, 30, 80]', '[10, 30, 50, 80]', '[80, 50, 30]'],
      why: L('<code>filter</code> păstrează 5, 3, 8; <code>map</code> îi înmulțește cu 10; <code>sorted</code> îi ordonează crescător.', '<code>filter</code> keeps 5, 3, 8; <code>map</code> multiplies by 10; <code>sorted</code> orders them ascending.') },
    { ch: 9, src: L('Cap. 9 · Stream-urile sunt leneșe', 'Ch. 9 · Streams are lazy'), code: `Stream.of("a", "b", "c")
    .peek(System.out::print)
    .map(String::toUpperCase)
    .forEach(System.out::print);`, wrong: ['abcABC', 'ABC', 'abc'],
      why: L('Stream-urile sunt leneșe: fiecare element trece prin tot lanțul înainte să vină următorul.', 'Streams are lazy: each element travels through the whole pipeline before the next one starts.') },
    { ch: 9, src: L('Cap. 9 · Switch expressions', 'Ch. 9 · Switch expressions'), code: `String day = "Saturday";
int numLetters = switch (day) {
    case "Monday", "Friday", "Sunday" -> 6;
    case "Tuesday"                    -> 7;
    case "Thursday", "Saturday"       -> 8;
    case "Wednesday"                  -> 9;
    default -> 0;
};
System.out.println(numLetters);`, wrong: ['6', '9', '0'],
      why: L('Un switch <i>expression</i> întoarce o valoare; cu <code>-&gt;</code> nu există „fall-through”, se execută doar ramura potrivită.', 'A switch <i>expression</i> produces a value; with <code>-&gt;</code> there is no fall-through, only the matching branch runs.') },
    { ch: 9, src: L('Cap. 9 · Records', 'Ch. 9 · Records'), code: `record Point(double x, double y) { }
var a = new Point(1, 2);
var b = new Point(1, 2);
System.out.println(a.equals(b) + " " + (a == b) + " " + a);`, wrong: ['true true Point[x=1.0, y=2.0]', 'false false Point@1b6d3586', 'true false Point(1.0, 2.0)'],
      why: L('Un <code>record</code> primește <code>equals</code> pe valori și un <code>toString</code> citibil, dar <code>==</code> compară tot referințele.', 'A <code>record</code> gets a value-based <code>equals</code> and a readable <code>toString</code>, but <code>==</code> still compares references.') },
    { ch: 9, src: L('Cap. 9 · Streams API', 'Ch. 9 · The Streams API'), code: `record Student(String name, int group) { }
List<Student> students = List.of(
    new Student("Ana", 4321), new Student("Dan", 4322),
    new Student("Maria", 4321), new Student("Ion", 4323));
List<String> names = students.stream()
    .filter(s -> s.group() == 4321)
    .map(Student::name)
    .sorted()
    .toList();
System.out.println(names + " " + students.stream().filter(s -> s.group() == 4321).count());`, wrong: ['[Ana, Maria] 4', '[Maria, Ana] 2', '[Ana, Dan, Maria, Ion] 2'],
      why: L('Exemplul din carte: <code>filter</code> păstrează grupa 4321, <code>map</code> ia numele, <code>sorted</code> le ordonează.', 'The book\'s example: <code>filter</code> keeps group 4321, <code>map</code> takes the names, <code>sorted</code> orders them.') },
    { ch: 9, src: L('Cap. 9 · IntStream', 'Ch. 9 · IntStream'), code: `System.out.println(IntStream.rangeClosed(1, 100).sum() + " " + IntStream.range(1, 100).sum());`, wrong: ['5050 5050', '4950 5050', '5050 5049'],
      why: L('<code>rangeClosed(1, 100)</code> include 100 (5050); <code>range(1, 100)</code> se oprește la 99 (4950).', '<code>rangeClosed(1, 100)</code> includes 100 (5050); <code>range(1, 100)</code> stops at 99 (4950).') },
  ];

  // ---------- Bug hunt (line numbers and messages checked with javac / java 21) ----------
  const BUGS = [
    { ch: 1, src: L('Cap. 1 · Erori de sintaxă', 'Ch. 1 · Syntax errors'), code: `public class Main {
    public static void main(String[] args)
        System.out.println("Hello Java!");
    }
}`, line: 2, kind: 'compile', msg: "Main.java:2: error: ';' expected",
      why: L('Exemplul din capitolul 1: lipsește <code>{</code> după <code>main(...)</code>. Compilatorul nu raportează cauza, ci locul unde nu mai înțelege codul.', 'The chapter 1 example: the <code>{</code> after <code>main(...)</code> is missing. The compiler does not report the cause, only the place where it stops making sense of the code.') },
    { ch: 2, src: L('Cap. 2 · Instrucțiuni', 'Ch. 2 · Statements'), code: `public class Main {
    public static void main(String[] args) {
        int students = 30
        System.out.println(students);
    }
}`, line: 3, kind: 'compile', msg: "Main.java:3: error: ';' expected",
      why: L('Fiecare instrucțiune se termină cu <code>;</code>. Compilatorul semnalează sfârșitul liniei 3.', 'Every statement ends with <code>;</code>. The compiler points at the end of line 3.') },
    { ch: 2, src: L('Laboratorul 1 · argumentele din linia de comandă', 'Laboratory 1 · command line arguments'), code: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello Java!");
        System.out.println(args[1]);
    }
}`, line: 4, kind: 'runtime', msg: 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 1 out of bounds for length 0\n\tat Main.main(Main.java:4)',
      why: L('Programul a pornit fără argumente, deci <code>args</code> are lungimea 0. Verifică <code>args.length</code> înainte, sau parcurge-l cu <code>for (String s : args)</code>.', 'The program started with no arguments, so <code>args</code> has length 0. Check <code>args.length</code> first, or walk it with <code>for (String s : args)</code>.') },
    { ch: 3, src: L('Cap. 3 · Tipul char', 'Ch. 3 · The char type'), code: `public class Main {
    public static void main(String[] args) {
        String course = 'Java';
        System.out.println(course);
    }
}`, line: 3, kind: 'compile', msg: 'Main.java:3: error: unclosed character literal',
      why: L('Ghilimelele simple sunt pentru <code>char</code> (un caracter). Șirurile folosesc ghilimele duble.', 'Single quotes are for a <code>char</code> (one character). Strings use double quotes.') },
    { ch: 3, src: L('Cap. 3 · Instrucțiunea if', 'Ch. 3 · The if statement'), code: `public class Main {
    public static void main(String[] args) {
        int grade = 8;
        if (grade = 10) {
            System.out.println("Perfect!");
        }
    }
}`, line: 4, kind: 'compile', msg: 'Main.java:4: error: incompatible types: int cannot be converted to boolean',
      why: L('<code>=</code> atribuie, <code>==</code> compară. O condiție trebuie să fie <code>boolean</code>.', '<code>=</code> assigns, <code>==</code> compares. A condition must be a <code>boolean</code>.') },
    { ch: 3, src: L('Cap. 3 · Vectori', 'Ch. 3 · Arrays'), code: `public class Main {
    public static void main(String[] args) {
        int[] grades = {9, 7, 10};
        int sum = 0;
        for (int i = 0; i <= grades.length; i++) {
            sum += grades[i];
        }
        System.out.println(sum);
    }
}`, line: 6, kind: 'runtime', msg: 'Exception in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3\n\tat Main.main(Main.java:6)',
      why: L('Indicii merg de la 0 la <code>length - 1</code>. Condiția corectă: <code>i &lt; grades.length</code>.', 'Indexes go from 0 to <code>length - 1</code>. The right condition: <code>i &lt; grades.length</code>.') },
    { ch: 3, src: L('Cap. 3 · Metode', 'Ch. 3 · Methods'), code: `public class Main {
    static String sign(int x) {
        if (x > 0) return "positive";
        else if (x < 0) return "negative";
    }

    public static void main(String[] args) {
        System.out.println(sign(0));
    }
}`, line: 5, kind: 'compile', msg: 'Main.java:5: error: missing return statement',
      why: L('Pentru <code>x == 0</code> nu există niciun <code>return</code>. Adaugă un <code>else</code> final.', 'For <code>x == 0</code> there is no <code>return</code>. Add a final <code>else</code>.') },
    { ch: 4, src: L('Cap. 4 · Încapsulare', 'Ch. 4 · Encapsulation'), code: `class Student {
    private String name;
    Student(String name) { this.name = name; }
}

public class Main {
    public static void main(String[] args) {
        Student s = new Student("Ana");
        System.out.println(s.name);
    }
}`, line: 9, kind: 'compile', msg: 'Main.java:9: error: name has private access in Student',
      why: L('Încapsulare: un câmp <code>private</code> se vede doar în clasa lui. Adaugă un getter <code>getName()</code>.', 'Encapsulation: a <code>private</code> field is visible only inside its class. Add a <code>getName()</code> getter.') },
    { ch: 4, src: L('Cap. 4 · Membri statici', 'Ch. 4 · Static members'), code: `public class Main {
    void greet() {
        System.out.println("Salut!");
    }

    public static void main(String[] args) {
        greet();
    }
}`, line: 7, kind: 'compile', msg: 'Main.java:7: error: non-static method greet() cannot be referenced from a static context',
      why: L('<code>main</code> este static: nu există un obiect <code>this</code>. Fă metoda <code>static</code> sau creează un obiect.', '<code>main</code> is static: there is no <code>this</code> object. Make the method <code>static</code> or create an object.') },
    { ch: 4, src: L('Cap. 4 · Supraîncărcare (NoOverloadDemo)', 'Ch. 4 · Overloading (NoOverloadDemo)'), code: `class NoOverloadDemo {
    void test(int a) {
        System.out.println("int parameter: " + a);
    }

    // This will not compile!
    int test(int a) {
        System.out.println("a: " + a);
        return a * a;
    }
}

public class Main {
    public static void main(String[] args) {
        NoOverloadDemo ob = new NoOverloadDemo();
        ob.test(7);
    }
}`, line: 7, kind: 'compile', msg: 'Main.java:7: error: method test(int) is already defined in class NoOverloadDemo',
      why: L('Exemplul din carte: supraîncărcarea cere parametri diferiți. Un alt tip întors nu e suficient.', 'The book\'s example: overloading needs different parameters. A different return type is not enough.') },
    { ch: 4, src: L('Cap. 4 · super() în constructori', 'Ch. 4 · super() in constructors'), code: `class Vehicle {
    String make, model;
    int year;
    Vehicle(String make, String model, int year) {
        this.make = make;
        this.model = model;
        this.year = year;
    }
}

class Car extends Vehicle {
    boolean isConvertible;
    Car(String make, String model, int year, boolean isConvertible) {
        this.isConvertible = isConvertible;
    }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(new Car("Toyota", "Corolla", 2025, false).make);
    }
}`, line: 13, kind: 'compile', msg: 'Main.java:13: error: constructor Vehicle in class Vehicle cannot be applied to given types;',
      why: L('Fără un apel explicit, compilatorul pune <code>super()</code>, dar <code>Vehicle</code> nu are constructor fără parametri. Prima linie din <code>Car</code> trebuie să fie <code>super(make, model, year);</code>.', 'Without an explicit call, the compiler inserts <code>super()</code>, but <code>Vehicle</code> has no constructor without parameters. The first line of <code>Car</code> must be <code>super(make, model, year);</code>.') },
    { ch: 5, src: L('Cap. 5 · Clase abstracte (AbstractDemo)', 'Ch. 5 · Abstract classes (AbstractDemo)'), code: `abstract class Shape {
    public String category;
    public abstract double area();
}

class Circle extends Shape {
    public static final double PI = 3.1415926535897;
    protected double radius;
    public Circle(double r) { radius = r; category = "Circle"; }
    public double area() { return PI * radius * radius; }
}

public class Main {
    public static void main(String[] args) {
        Shape[] shapes = { new Circle(2.0), new Circle(5.0) };
        for (int i = 0; i < shapes.length; i++) {
            System.out.println("Area: " + shapes[i].area());
            System.out.println("PI is: " + shapes[i].PI);
        }
    }
}`, line: 18, kind: 'compile', msg: 'Main.java:18: error: cannot find symbol',
      why: L('Eroarea din carte: prin tipul <code>Shape</code> se văd doar membrii lui <code>Shape</code>; <code>PI</code> aparține lui <code>Circle</code>.', 'The book\'s error: through the <code>Shape</code> type you only see the members of <code>Shape</code>; <code>PI</code> belongs to <code>Circle</code>.') },
    { ch: 5, src: L('Cap. 5 · Interfețe și variabile (IConst)', 'Ch. 5 · Interfaces and variables (IConst)'), code: `interface IConst {
    int MIN = 0;
    int MAX = 10;
    String ERRORMSG = "Limit Error";
}

public class Main implements IConst {
    public static void main(String[] args) {
        int[] nums = new int[MAX];
        MAX = 20;
        System.out.println(nums.length);
    }
}`, line: 10, kind: 'compile', msg: 'Main.java:10: error: cannot assign a value to static final variable MAX',
      why: L('Variabilele unei interfețe sunt implicit <code>public static final</code>: constante care nu pot fi modificate.', 'The variables of an interface are implicitly <code>public static final</code>: constants that cannot be changed.') },
    { ch: 5, src: L('Cap. 5 · Implementarea interfețelor', 'Ch. 5 · Implementing interfaces'), code: `interface Shape {
    double area();
}

class Square implements Shape {
    double side = 2;
    double perimeter() { return 4 * side; }
}

public class Main {
    public static void main(String[] args) {
        System.out.println(new Square().perimeter());
    }
}`, line: 5, kind: 'compile', msg: 'Main.java:5: error: Square is not abstract and does not override abstract method area() in Shape',
      why: L('O clasă care implementează o interfață trebuie să implementeze toate metodele ei abstracte.', 'A class implementing an interface must implement all of its abstract methods.') },
    { ch: 12, src: L('Laboratorul 3 · clasa Person', 'Laboratory 3 · the Person class'), code: `abstract class Person {
    String name;
    String surname;
}

public class Main {
    public static void main(String[] args) {
        Person p = new Person();
        System.out.println(p);
    }
}`, line: 8, kind: 'compile', msg: 'Main.java:8: error: Person is abstract; cannot be instantiated',
      why: L('În Laboratorul 3, <code>Person</code> e abstractă: creezi obiecte <code>Student</code> sau <code>Professor</code>, care o extind.', 'In Laboratory 3, <code>Person</code> is abstract: you create <code>Student</code> or <code>Professor</code> objects, which extend it.') },
    { ch: 6, src: L('Cap. 6 · Parcurgerea colecțiilor', 'Ch. 6 · Iterating collections'), code: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        List<String> names = new ArrayList<>(List.of("Ana", "Dan", "Ion"));
        for (String n : names) {
            if (n.startsWith("A")) {
                names.remove(n);
            }
        }
        System.out.println(names);
    }
}`, line: 6, kind: 'runtime', msg: 'Exception in thread "main" java.util.ConcurrentModificationException\n\tat java.base/java.util.ArrayList$Itr.checkForComodification(ArrayList.java:1095)\n\tat java.base/java.util.ArrayList$Itr.next(ArrayList.java:1049)\n\tat Main.main(Main.java:6)',
      why: L('Nu modifica o listă în timp ce o parcurgi cu for-each. Folosește <code>names.removeIf(n -&gt; n.startsWith("A"))</code>.', 'Don\'t modify a list while iterating it with for-each. Use <code>names.removeIf(n -&gt; n.startsWith("A"))</code>.') },
    { ch: 7, src: L('Cap. 7 · Declararea excepțiilor (ThrowsDemo)', 'Ch. 7 · Declaring exceptions (ThrowsDemo)'), code: `public class Main {
    static void throwOne() {
        System.out.println("Inside throwOne.");
        throw new IllegalAccessException("demo");
    }

    public static void main(String[] args) {
        try {
            throwOne();
        } catch (IllegalAccessException e) {
            System.out.println("Caught " + e);
        }
    }
}`, line: 4, kind: 'compile', msg: 'Main.java:4: error: unreported exception IllegalAccessException; must be caught or declared to be thrown',
      why: L('<code>IllegalAccessException</code> este verificată. Varianta din carte declară metoda <code>static void throwOne() throws IllegalAccessException</code>.', '<code>IllegalAccessException</code> is checked. The book\'s version declares the method as <code>static void throwOne() throws IllegalAccessException</code>.') },
    { ch: 9, src: L('Cap. 9 · Records', 'Ch. 9 · Records'), code: `public class Main {
    record Point(int x, int y) {}

    public static void main(String[] args) {
        Point p = new Point(1, 2);
        p.x = 5;
        System.out.println(p);
    }
}`, line: 6, kind: 'compile', msg: 'Main.java:6: error: cannot assign a value to final variable x',
      why: L('Componentele unui <code>record</code> sunt <code>final</code>. Creează un record nou: <code>new Point(5, p.y())</code>.', 'Record components are <code>final</code>. Create a new record: <code>new Point(5, p.y())</code>.') },
    { ch: 9, src: L('Cap. 9 · Exercițiul 2: un case lipsă', 'Ch. 9 · Exercise 2: a missing case'), code: `sealed interface Shape permits Circle, Rectangle, Triangle { }
record Circle(double radius) implements Shape { }
record Rectangle(double width, double height) implements Shape { }
record Triangle(double base, double height) implements Shape { }

public class Main {
    static double area(Shape s) {
        return switch (s) {
            case Circle c -> Math.PI * c.radius() * c.radius();
            case Rectangle(double w, double h) -> w * h;
        };
    }

    public static void main(String[] args) {
        System.out.println(area(new Triangle(3, 4)));
    }
}`, line: 8, kind: 'compile', msg: 'Main.java:8: error: the switch expression does not cover all possible input values',
      why: L('Exact ce cere exercițiul 2 să verifici: interfața e sealed, deci compilatorul știe că lipsește cazul <code>Triangle</code>.', 'Exactly what exercise 2 asks you to confirm: the interface is sealed, so the compiler knows the <code>Triangle</code> case is missing.') },
  ];

  // ---------- JVM pipeline / tools / timeline ----------
  const PIPELINE = [
    { kind: 'order', title: L('Drumul programului Example.java', 'The journey of Example.java'), ch: 2, src: L('Cap. 2 · Primul program', 'Ch. 2 · The first program'),
      prompt: L('Apasă pașii în ordinea corectă, de la codul sursă până la procesor.', 'Click the steps in the right order, from source code to the CPU.'),
      items: [L('Scrii Example.java', 'You write Example.java'), L('javac Example.java', 'javac Example.java'), L('Example.class (bytecode)', 'Example.class (bytecode)'), L('java Example pornește JVM-ul', 'java Example starts the JVM'), L('Class loader încarcă clasa', 'The class loader loads the class'), L('Bytecode verifier verifică codul', 'The bytecode verifier checks the code'), L('Interpretorul + JIT produc cod mașină', 'Interpreter + JIT produce machine code')] },
    { kind: 'match', title: L('Uneltele din JDK', 'The JDK tools'), ch: 2, src: L('Cap. 2 · JDK, JRE și JVM', 'Ch. 2 · JDK, JRE and JVM'),
      prompt: L('Potrivește fiecare unealtă cu ce face.', 'Match each tool with what it does.'),
      pairs: [['javac', L('compilează .java în .class', 'compiles .java into .class')], ['java', L('pornește JVM-ul și rulează programul', 'starts the JVM and runs the program')], ['jshell', L('rulează instrucțiuni una câte una (REPL)', 'runs statements one at a time (REPL)')], ['javadoc', L('generează documentație HTML', 'generates HTML documentation')], ['jar', L('împachetează clasele într-o arhivă', 'packages classes into an archive')], ['jlink', L('creează un runtime Java personalizat', 'builds a custom Java runtime')]] },
    { kind: 'order', title: L('Pașii JDBC', 'The JDBC workflow'), ch: 11, src: L('Cap. 11 · Accesul la baze de date', 'Ch. 11 · Database access'),
      prompt: L('Ordonează pașii prin care un program citește date dintr-o bază de date.', 'Order the steps a program takes to read data from a database.'),
      items: [L('Deschizi conexiunea: DriverManager.getConnection(url, ...)', 'Open the connection: DriverManager.getConnection(url, ...)'), L('Pregătești interogarea: conn.prepareStatement(sql)', 'Prepare the query: conn.prepareStatement(sql)'), L('Completezi parametrii ?: stmt.setString(1, "A%")', 'Fill in the ? parameters: stmt.setString(1, "A%")'), L('Execuți: stmt.executeQuery() întoarce un ResultSet', 'Execute: stmt.executeQuery() returns a ResultSet'), L('Parcurgi rezultatele: while (rs.next())', 'Walk the results: while (rs.next())'), L('Închizi totul (try-with-resources)', 'Close everything (try-with-resources)')] },
    { kind: 'match', title: L('Bibliotecile ecosistemului Java', 'Libraries of the Java ecosystem'), ch: 11, src: L('Cap. 11 · Unelte și biblioteci', 'Ch. 11 · Tools and libraries'),
      prompt: L('Potrivește fiecare unealtă sau bibliotecă cu rolul ei.', 'Match each tool or library with its role.'),
      pairs: [['Maven', L('build cu pom.xml și dependențe din Maven Central', 'builds with pom.xml and dependencies from Maven Central')], ['Gradle', L('build cu build.gradle.kts, standard pe Android', 'builds with build.gradle.kts, the Android standard')], ['JUnit', L('teste unitare', 'unit tests')], ['Hibernate', L('ORM: obiecte Java salvate în tabele (JPA)', 'ORM: Java objects stored in tables (JPA)')], ['SLF4J + Logback', L('jurnalizare (logging)', 'logging')], ['RabbitMQ', L('mesaje între aplicații (cozi)', 'messaging between applications (queues)')]] },
    { kind: 'order', title: L('Cronologia Java modern', 'The modern Java timeline'), ch: 9, src: L('Cap. 9 · Java modern', 'Ch. 9 · Modern Java'),
      prompt: L('Ordonează noutățile după versiunea în care au devenit standard.', 'Order the features by the version that made them standard.'),
      items: [L('Java 8: lambda și Streams API', 'Java 8: lambdas and the Streams API'), L('Java 10: var', 'Java 10: var'), L('Java 14: switch expressions', 'Java 14: switch expressions'), L('Java 16: records', 'Java 16: records'), L('Java 17 (LTS): clase sealed', 'Java 17 (LTS): sealed classes'), L('Java 21 (LTS): pattern matching în switch, virtual threads', 'Java 21 (LTS): pattern matching for switch, virtual threads'), L('Java 25 (LTS): void main() și IO.println', 'Java 25 (LTS): void main() and IO.println')] },
  ];

  // ---------- race condition ----------
  const RACE = [
    { incs: 1, sync: false, goal: 1, title: L('Actualizarea pierdută', 'The lost update'),
      prompt: L('Două fire execută <code>count++</code>. Programul ar trebui să ajungă la 2. Alege tu ordinea pașilor astfel încât rezultatul final să fie <b>1</b>.', 'Two threads run <code>count++</code>. The program should reach 2. Choose the order of the steps so that the final result is <b>1</b>.') },
    { incs: 2, sync: false, goal: 2, title: L('Dublu ghinion', 'Double trouble'),
      prompt: L('Fiecare fir face acum <code>count++</code> de două ori. Corect ar fi 4. Poți ajunge la <b>2</b>?', 'Each thread now runs <code>count++</code> twice. The right answer is 4. Can you reach <b>2</b>?') },
    { incs: 2, sync: true, goal: 4, title: L('synchronized', 'synchronized'),
      prompt: L('Acum <code>count++</code> este într-o metodă <code>synchronized</code>. Încearcă orice ordine: firul care nu are lacătul trebuie să aștepte. Termină execuția.', 'Now <code>count++</code> is inside a <code>synchronized</code> method. Try any order: the thread without the lock has to wait. Finish the run.') },
  ];

  return { PREDICT, BUGS, PIPELINE, RACE, L };
})();
if (typeof module !== 'undefined') module.exports = Games;
