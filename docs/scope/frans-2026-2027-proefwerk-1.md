# Scope: Proefwerk 1 Frans (2026-2027)

Sources (in `assets/2026-2027/proefwerk-1/`, private):

- studiewijzer: 4 photos
- `D1-Leerwerkboek-met-oplossingen.pdf`: Dossier 1, book pp. 13–92 (**PDF page ≈ book page − 12**)
- `D2-Leerwerkboek-met-oplossingen.pdf`: Dossier 2, book pp. 93–168 (**PDF page ≈ book page − 92**)

## Scope rules

1. **Only words that occur in the PDFs, on the pages the studiewijzer lists.** No extra words,
   even if they fit the topic.
2. "Déjà vu" content from last year's book (*Coup de main 5*) is
   only used where it actually appears in the PDFs on the listed pages.
3. **Known verbs in all tenses:** a verb in scope is practised in all four tenses (présent, futur proche,
   passé récent, passé composé). The "bundel" for irregular verbs is the PDF. The PDF has no irregular-verb table
   (it refers to last year's book), so only irregular verbs that **occur on the listed pages** are included
   (e.g. aller, partir, voir, boire, faire, prendre, vivre, construire, …; the list is
   `content/2026-2027/proefwerk-1/verbs.json`). The présent of *voir*, *mettre* and *lire* is left out by rule 4;
   their other tenses are practised.
4. Grammar from Dossier 2 after p. 106 (voir/devoir/mettre/lire, ce/cet/cette, pp. 110–116) is
   **out of scope**.
5. Reading skills are practised with **original short texts** (questionnaires, ads, infographics
   in words) written for the app, applying the strategy tips. The book's texts are never used.

## Dossier 1: Adieu les vacances

The *In app* column says how the app covers a row. The exercises in `content/2026-2027/proefwerk-1/exercises.json`
cover the rows marked vocab, preposition engine, conjugation engine and theory, and the rows marked original texts,
ads and posters with the exercise *Lezen* over `texts.json`. TODO: templates (milestone 4).

### En route 1: Destinations ailleurs

| Ik kan … | Theorie | Oefeningen (book) | In app |
|---|---|---|---|
| een vragenlijst invullen / gericht info uit een tekst halen | strategie p. 17–18 | – | ✅ original texts |
| mijn ideale vakantie / droombestemming beschrijven | Actes de parole p. 16 | – | ✅ phrases + tiles |
| landen, nationaliteiten en talen benoemen | Vocabulaire p. 20–21 | 5 p. 22, 7 p. 23–24, 9 p. 24–25, 10 p. 25 | ✅ vocab |
| mezelf voorstellen | Actes de parole p. 25 | – | ✅ phrases + tiles |
| voorzetsels bij landen, steden en dorpen | Grammaire p. 30–31 | 15 p. 31, 17–18 p. 32 | ✅ preposition engine + theory |

### En route 2: La routine quotidienne

| Ik kan … | Theorie | Oefeningen (book) | In app |
|---|---|---|---|
| info uit een video structureren / uit een infographic halen | strategie p. 37–38 | – | ✅ original texts (video: not possible) |
| kleding en het weer benoemen, weerbericht beschrijven, hoe ik me kleed | Vocabulaire p. 40, 41, 45 | 6, 7, 8, 10, 11, 13, 17 (p. 41–51) | ✅ vocab + weather → clothing mapping |
| wederkerende werkwoorden: indicatif présent, futur proche, passé récent | Grammaire p. 52–53, 55 | 20–27, 29 (p. 54–57) | ✅ conjugation engine + theory |

Rules to drill: reflexive pronoun per person; `me/te/se → m'/t'/s'` before a vowel or mute h; stem changes
(type *répéter* é→è, *payer* y→i, *appeler* l→ll, *acheter* e→è); negation
`ne + pronom + verbe + pas/jamais/plus`; futur proche `je vais me lever`; passé récent `je viens de me lever`.

The other verbs in scope (rule 3) are practised in these three tenses in a separate exercise, which counts towards
this row because this is where the book teaches the futur proche and passé récent (p. 55).

### En route 3: Des vacances pour tous les gouts

| Ik kan … | Theorie | Oefeningen (book) | In app |
|---|---|---|---|
| keuze maken uit advertenties / info uit een advertentie halen | strategie p. 61, 64 | – | ✅ original ads |
| motiveren welk kamp mijn voorkeur heeft | Actes de parole p. 64 | 4 p. 64 | ✅ phrases |
| vakantieactiviteiten benoemen | Vocabulaire p. 65–66 | 7, 8 p. 66, 10 p. 67, 11 p. 69 | ✅ vocab |
| ideale activiteiten op vakantie beschrijven | – | 14 p. 72 | ✅ tiles / templates |
| werkwoorden (regelmatig, onregelmatig, wederkerend) in de passé composé | Grammaire p. 74–75 | herhaling PC, 17–19 p. 75–76, 22 p. 77 | ✅ engine + theory |
| beschrijven wat ik op vakantie gedaan heb | – | 25 p. 79 | ✅ templates in PC |

Passé composé rules: auxiliary choice (avoir/être; all pronominal verbs → être), agreement of the participle
with the subject when the auxiliary is être, negation `ne + pronom + auxiliaire + pas + participe`, time markers
(hier, la semaine passée, le mois dernier vs. maintenant, aujourd'hui, en ce moment).

The book teaches agreement with the subject for every pronominal verb in the passé composé. Pronominal
verbs followed by a direct object (se brosser les dents, se sécher les cheveux) are an exception in French
(*elle s'est brossé les dents*, no agreement), and the book does not cover it. Exercises therefore never ask for the
passé composé of such verbs; the engine flags these forms (see docs/ENGINE.md) and generators skip them.
The other tenses of these verbs are practised normally.

## Dossier 2: La francophonie, En route 1: Au cinéma

| Ik kan … | Theorie | Oefeningen (book) | In app |
|---|---|---|---|
| gericht info uit een affiche halen | strategie p. 95 | – | ✅ original posters (in text, no images) |
| zeggen of ik een film wel/niet wil zien en waarom | Actes de parole p. 97–98 | 3 p. 98 | ✅ phrases |
| woordenschat over films | Vocabulaire p. 101–102 | 5 p. 102, 7 p. 104 | ✅ vocab |
| een film aanbevelen of afraden | Actes de parole p. 106 | 9 p. 106 | ✅ phrases |

## Vocabulary sources

- D1 "Les nouveaux mots" (book pp. 84–91), per En route, all in scope.
- D2 "Les nouveaux mots", En route 1 Au cinéma (book ≈ pp. 159–161). The list is cross-checked against
  pp. 95–106: words that only appear on later pages (107–118) are **excluded**.
- The vocabulary boxes and actes de parole on the listed pages.
- Only word and translation are used. Example sentences are rewritten.
