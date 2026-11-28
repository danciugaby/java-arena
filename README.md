# Java Arena

**Joacă:** https://danciugaby.github.io/java-arena/

Provocări de programare Java în stil CodinGame, construite pe exercițiile, exemplele și laboratoarele din cartea cursului de Java (ediția actualizată pentru Java 21/25). Studenții scriu cod Java real, care rulează direct în browser, primesc un scor și urcă din liga Lemn până în Legendă. Fiecare provocare arată sursa din carte (capitolul și exercițiul sau laboratorul). Interfața este în română și engleză.

*Java programming challenges in the style of CodinGame, built on the exercises, examples and laboratories of the Java course book. Students write real Java that runs right in the browser, get a score and climb from the Wood league to Legend. Every challenge shows its source in the book (chapter and exercise or laboratory). The interface is in Romanian and English.*

## Activități

| Cap. | Activitate | Sursa din carte | Tip |
|---|---|---|---|
| 1–2 | De la .java la procesor: Example.java prin JVM, uneltele JDK, pașii JDBC, bibliotecile, cronologia Java | cap. 2, 9, 11 | mini-joc |
| 2 | Hello Java!: primul program, argumentele din linia de comandă, `void main()` din Java 25 | Laboratorul 1 | cod scurt |
| 2 | Validatorul de parole | cap. 2, ex. 5 | cod scurt |
| 3 | Vectori și matrice: elemente comune, palindrom, sumele coloanelor | cap. 3, ex. 1–3 | cod scurt |
| 3 | Robotul de cristale: bucle și condiții, scorul este numărul de acțiuni, 3 hărți ascunse | cap. 3 | optimizare |
| 3 | Sortarea șirurilor: `compareTo()`, `join()`, `split()` pe „Now is the time…” | cap. 3, ex. 4 | cod scurt |
| 4 | Vehicle și Car: `super`, supraîncărcarea lui `startEngine()` | cap. 4, ex. 3–5 | puzzle |
| 4 | CourseManager cu vectori | Laboratorul 2 | puzzle |
| 5 | Fabrica de forme: `AbstractDemo`, `Square extends Rectangle` | cap. 5 | puzzle |
| 5 | Stiva care crește: `IntStack`, `DynStack`, `IntQueue`, `DynQueue` | cap. 5, ex. 2–5 | puzzle |
| 6 | Frecvența cuvintelor pe textul „lorem ipsum” | cap. 6, ex. 1–6 | cod scurt |
| 6 | `Pair`, `Searcher`, `minmax`: generice | cap. 6, ex. 7–9 | puzzle |
| 7 | Notele greșite: `InvalidGradeException` | cap. 7 | puzzle |
| 7 | Punctele din fișierul CSV | cap. 7, ex. 3 | puzzle |
| 7 | Condiția de cursă: `count++` pe două fire, apoi `synchronized` | cap. 7, ex. 4; Laboratorul 7 | mini-joc |
| 8 | Clasamentul și biblioteca: `HashMap`, `TreeMap`, `Comparator.comparing` | cap. 8, ex. 1–2 | puzzle |
| 9 | Forme sigilate: records, `sealed`, `switch` cu tipare, `when`, `_` | cap. 9, ex. 2 | puzzle |
| 9 | Recorduri și switch: `Student` ca record, calculatorul cu switch expression | cap. 9, ex. 1 și 4 | puzzle |
| 9 | Fluxul de studenți: `groupingBy`, `counting`, `joining`, fără bucle | cap. 9, ex. 3 | cod scurt |
| 12 | CSVManager: `professors.csv`, `courses.csv`, câmpuri între ghilimele | Laboratoarele 5–6 | puzzle |
| 12 | Boss: `Person`, `CourseOperations`, `Set<Student>`, `Comparable`, `CourseNotFoundException` | Laboratoarele 3–5 | boss |
| 1–12 | Ce afișează? (33 de exemple, majoritatea din carte) / Vânătoarea de bug-uri (19 erori, inclusiv cele din carte) | toată cartea | arcade |

**Ligi:** Lemn = trec testele vizibile · Bronz = trec și testele ascunse · Argint, Aur, Legendă = cerințe suplimentare (cod mai scurt, câmpuri private, excepții verificate, fără bucle etc.).

## Cum funcționează

`src/mj-*.js` este un interpretor Java scris în JavaScript (subset de Java 25): clase, moștenire, interfețe cu metode `default`, clase abstracte, records, enum, interfețe sealed, `switch` cu tipare și deconstrucție de records, lambda, method references, Streams API și `Collectors`, colecții (`ArrayList`, `HashMap` cu aceeași ordine de iterare ca JDK, `TreeMap`, `ArrayDeque`, `PriorityQueue` etc.), excepții cu stack trace, `Scanner`, `String.format`, `IO.println`. Mesajele de eroare urmează formatul javac.

Limitări: firele de execuție rulează pe rând; recursivitatea e limitată la ~550 de apeluri; depășirea `int` se aplică la atribuire; `==` pe `String` compară valorile.

Progresul se păstrează în `localStorage`, în browserul fiecărui student.

## Dezvoltare

```sh
npm ci
npm run build      # -> dist/index.html (un singur fișier)
npm test           # cere un JDK 21 (javac/java) în PATH
```

`npm test` rulează fiecare program din `test/cases*.txt` atât cu JDK-ul real, cât și cu interpretorul, și compară ieșirile. Verifică apoi că soluțiile de referință ating liga Legendă, că soluțiile și codul de start se compilează cu `javac` (`test/javac-check.js`), că valorile așteptate de teste sunt cele afișate de JDK (`test/java-verify.js`) și că răspunsurile din mini-jocuri coincid cu ce afișează Java.

La fiecare push pe `main`, workflow-ul `.github/workflows/pages.yml` construiește și testează site-ul, apoi îl publică pe ramura `gh-pages`.

| Fișier | Conținut |
|---|---|
| `src/mj-parse.js` | lexer și parser Java |
| `src/mj-runtime.js`, `src/mj-exec.js` | valori, clase, evaluare, apeluri |
| `src/mj-lib.js` | biblioteca standard (String, colecții, streams, Optional, formatare) |
| `src/challenges.js` | provocările, testele, ligile |
| `src/games.js` | conținutul mini-jocurilor |
| `src/app.js`, `src/app.css` | interfața |
