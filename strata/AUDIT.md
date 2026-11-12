# Strata — book audit

A check of every round against _The Story of the World, Volume 1: Ancient Times_, 25th Anniversary
Expanded Edition (Well-Trained Mind Press, 2025), whose chapter order the game follows. Every change
is recorded on the item itself in `sotw1_corpus.json`, under `audit`; this file is the same
information gathered in one place, for checking against a copy of the book.

## How the audit was done

The text of the book was not to hand. Three things stood in for it: the 86 items that already
record the book's own date for their subject (`sotwTime`, or a time label beginning "Book:"),
which were left alone as certainly in the book; the chapter titles in `index.html`; and the
publisher's account of what the 25th Anniversary edition adds — two chapters on East Asia
(chapter 39, _Troubles in China_, and chapter 40, _Lands East of China_), the Silk Road, Han China,
ancient Korea, and ten mini-biographies placed between chapters, including Shammuramat, Draco and
Solon, Ajatashatru, Mencius, Zhang Qian, Spartacus, Judas Maccabee, Pliny the Younger, and Zhang
Heng. Everything else was judged on whether a child reading the chapter would meet it: specialist
archaeology, historians' period labels, and people or episodes below the level of the book's
narrative were held out.

Nothing has been deleted. A held-out item is `tier: "C"`, out of play unless
`SETTINGS.includeTierC` is switched on; to restore one, set its `tier` back to `"A"` or `"B"` and
run `python3 strata/build.py`.

## Chapters 39 and 40

Eighteen rounds on the Christians and the late empire were filed under chapters 39 and 40, which
in this edition are about China and Korea. They have moved to the Rome chapters on either side.
Where the right chapter was uncertain, the later one was used, so that no one choosing a range
of chapters meets a round before reading its chapter. Items from the mini-biographies follow the
same rule and are filed under the chapter after the biography.

| Round | id | Change |
|---|---|---|
| Solon | `c21-solon` | Was filed under chapter 20; moved to chapter 21 (after Sparta and Athens, with the biography of Draco and Solon). |
| The catacombs | `c37-catacombs` | Was filed under chapter 39; moved to chapter 37 (Rome and the Christians). |
| The Council of Jerusalem | `c37-council-of-jerusalem` | Was filed under chapter 39; moved to chapter 37 (Rome and the Christians). |
| The road to Damascus | `c37-damascus-road` | Was filed under chapter 39; moved to chapter 37 (Rome and the Christians). |
| The writing of the gospels | `c37-gospels-written` | Was filed under chapter 39; moved to chapter 37 (Rome and the Christians). |
| Paul | `c37-paul` | Was filed under chapter 39; moved to chapter 37 (Rome and the Christians). |
| Augustine of Hippo | `c38-augustine` | Was filed under chapter 39; moved to chapter 38 (Rome Begins to Weaken). |
| Perpetua | `c38-perpetua` | Was filed under chapter 39; moved to chapter 38 (Rome Begins to Weaken). |
| The spread of Christianity | `c38-spread-of-christianity` | Was filed under chapter 39; moved to chapter 38 (Rome Begins to Weaken). |
| The Battle of Adrianople | `c41-adrianople` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The final division of the empire | `c41-division-395` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The Germanic peoples | `c41-germanic-peoples` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The Goths cross the Danube | `c41-goths-cross-danube` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| Hadrian's Wall | `c41-hadrians-wall` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The Huns arrive in Europe | `c41-huns-arrive` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The crossing of the Rhine | `c41-rhine-crossing` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| Christianity becomes the state religion | `c41-state-religion` | Was filed under chapter 39; moved to chapter 41 (The Attacking Barbarians). |
| Theodosius I | `c41-theodosius` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |
| The Vandals | `c41-vandals` | Was filed under chapter 40; moved to chapter 41 (The Attacking Barbarians). |

## Held out (27)

| Ch. | Round | id | Why |
|---|---|---|---|
| 2 | Hierakonpolis (Nekhen) | `c02-hierakonpolis` | An archaeological site; the chapter tells the two kingdoms and their union without naming the predynastic capitals. |
| 2 | The Narmer Palette | `c02-narmer-palette` | An artifact known from archaeology rather than from the chapter's story of Narmer. |
| 5 | The Gutians | `c05-gutians` | The invaders who ended Akkad are not a subject of the chapter. |
| 7 | The Old Babylonian Empire | `c07-old-babylonian-empire` | A historians' period label that duplicates Hammurabi and Babylon, which the chapter does cover. |
| 8 | The Sumerian Gilgamesh poems | `c08-gilgamesh-poems` | Splits the Gilgamesh story into a Sumerian and a Babylonian version, a scholarly distinction the book does not draw; the epic itself stays in play. |
| 8 | Mari | `c08-mari` | An excavated palace city not named in the chapter. |
| 10 | Shang ritual bronzes | `c10-shang-bronzes` | A class of museum artifact rather than something the chapter describes. |
| 13 | Kerma | `c13-kerma` | The Kushite capital, known from archaeology; not part of the chapter's Middle Kingdom story. |
| 13 | The Egyptian forts at the Second Cataract | `c13-nubian-forts` | The Second Cataract forts are specialist archaeology, not book material. |
| 16 | Linear B | `c16-linear-b` | A script name from archaeology; Linear A was already held out on the same ground. |
| 16 | The Sea Peoples and the Bronze Age collapse | `c16-sea-peoples` | The Bronze Age collapse is a scholarly framework the chapter does not use. |
| 24 | The Cyrus Cylinder | `c24-cyrus-cylinder` | An artifact; the book tells Cyrus's policy of sending exiles home without it. |
| 24 | The tomb of Cyrus | `c24-pasargadae` | Cyrus's tomb is not part of the chapter. |
| 25 | The Upanishads | `c25-upanishads` | Later Vedic philosophy, beyond the chapter's account of the Aryans and the Vedas. |
| 26 | The Spring and Autumn period | `c26-spring-and-autumn` | A historians' period label; the chapter's China is the Zhou, Confucius, and the Warring States. |
| 27 | Alcibiades | `c27-alcibiades` | The Peloponnesian War is told in outline; its individual politicians are not. |
| 27 | The Delian League | `c27-delian-league` | An alliance treaty, beyond the chapter's outline of the wars. |
| 27 | The Sicilian Expedition | `c27-sicilian-expedition` | A campaign within the Peloponnesian War that the chapter does not reach. |
| 29 | Mahayana Buddhism | `c29-mahayana` | A later Buddhist school, beyond the chapter's Asoka. |
| 29 | The Tripitaka | `c29-tripitaka` | The Buddhist canon's written form, not a subject of the chapter. |
| 30 | La Venta | `c30-la-venta` | An Olmec site name; the chapter's Olmecs are the colossal heads and the people. |
| 33 | Xianyang | `c33-xianyang` | The Qin capital is not named in the chapter's story of Shi Huangdi. |
| 34 | The Battle of Pharsalus | `c34-pharsalus` | The civil-war battle is not named in the chapter. |
| 35 | Suetonius | `c35-suetonius` | A Roman biographer, a source behind the story rather than part of it. |
| 37 | The Council of Jerusalem | `c37-council-of-jerusalem` | An episode from Acts the book does not tell. |
| 38 | Augustine of Hippo | `c38-augustine` | Augustine belongs to the next volume's world, not this book's chapters on Rome and the Christians. |
| 38 | The Tetrarchy | `c38-tetrarchy` | A historians' term; Diocletian's division of the empire and Maximian stay in play. |

## Brought into play (3)

Held out before as enrichment; the 25th Anniversary edition covers them.

| Ch. | Round | id | Why |
|---|---|---|---|
| 21 | Solon | `c21-solon` | The 25th Anniversary edition adds a biography of Draco and Solon. |
| 33 | The Han dynasty | `c33-han-dynasty` | The 25th Anniversary edition adds the beginning of the Han dynasty to the chapter on China's first dynasties. |
| 36 | The Maccabean revolt | `c36-maccabean-revolt` | The 25th Anniversary edition adds a biography of Judas Maccabee. |

## Added (17)

New rounds for chapters and biographies that had none, and for how people lived. Tier B marks
the ones resting on a chapter's title rather than on a confirmed section.

| Ch. | Round | id | Tier | Category | Basis |
|---|---|---|---|---|---|
| 1 | Farmers sow the first fields of wheat and barley | `c01-first-farmers` | A | daily-life | Chapter 1: the nomads who became the first farmers. |
| 2 | Farmers plant in the mud left behind by a yearly flood | `c02-nile-farming` | A | daily-life | Chapter 2: why people settled on the Nile. |
| 3 | Papyrus | `c03-papyrus` | A | invention | Chapter 3: Egyptian writing. |
| 14 | Hatshepsut's expedition to Punt | `c14-punt` | A | daily-life | Chapter 14: Hatshepsut. |
| 19 | Shammuramat | `c19-shammuramat` | A | ruler | 25th Anniversary edition biography of Shammuramat; filed after the Assyrian chapters. |
| 21 | Draco's laws | `c21-draco` | A | text | 25th Anniversary edition biography of Draco and Solon. |
| 26 | Ajatashatru | `c26-ajatashatru` | A | ruler | 25th Anniversary edition biography of Ajatashatru; filed after the chapter on the Aryans of India. |
| 27 | Mencius | `c27-mencius` | A | person | 25th Anniversary edition biography of Mencius; filed after the chapter on China's thinkers. |
| 34 | The Silk Road | `c34-silk-road` | A | daily-life | 25th Anniversary edition: the Silk Road and the biography of Zhang Qian, between chapters 33 and 34. |
| 35 | The Julian calendar | `c35-julian-calendar` | B | invention | Chapter 35: Caesar's rule in Rome. |
| 35 | The revolt of Spartacus | `c35-spartacus` | A | event | 25th Anniversary edition biography of Spartacus; filed with Caesar's rise. |
| 36 | The first Hanukkah | `c36-hanukkah` | A | daily-life | 25th Anniversary edition biography of Judas Maccabee. |
| 39 | The end of the Han dynasty | `c39-end-of-han` | A | event | Chapter 39: Troubles in China. |
| 39 | Pliny the Younger's letters | `c39-pliny` | A | text | 25th Anniversary edition biography of Pliny the Younger, between chapters 38 and 39. |
| 40 | Dangun and the first Korean kingdom | `c40-dangun` | B | deity-or-myth | Chapter 40: Lands East of China — ancient Korea. |
| 40 | Zhang Heng's earthquake detector | `c40-seismoscope` | A | invention | 25th Anniversary edition biography of Zhang Heng, between chapters 39 and 40. |
| 40 | The Three Kingdoms of Korea | `c40-three-kingdoms-korea` | B | empire-or-dynasty | Chapter 40: Lands East of China — ancient Korea. |

## Kept, but worth checking against the book (24)

Plausibly in the book, and left in play; each is a one-line question for someone with a copy.

| Ch. | Round | id | Check |
|---|---|---|---|
| 1 | The stone walls of Jericho | `c01-jericho-walls` | Whether the first chapter names Jericho among the earliest towns. |
| 2 | Horus | `c02-horus` | Whether Horus appears beyond the Osiris story. |
| 4 | Mastaba tombs | `c04-mastaba` | Whether the pyramid section mentions the mastabas that came before. |
| 7 | Marduk | `c07-marduk` | Whether Marduk is named in the Hammurabi chapter. |
| 7 | Dividing the hour into sixty minutes | `c07-sexagesimal-time` | Whether the book credits Babylon with sixty-minute hours. |
| 8 | Ishtar | `c08-ishtar` | Whether the book's retelling of Gilgamesh keeps Ishtar. |
| 13 | Avaris | `c13-avaris` | Whether the Hyksos capital is named. |
| 16 | The Dorians | `c16-dorians` | Whether the Dorians are named in the Greek dark age. |
| 16 | The Lion Gate | `c16-lion-gate` | Whether the Lion Gate is described. |
| 23 | The great ziggurat of Babylon | `c23-etemenanki` | Whether Babylon's ziggurat is described. |
| 24 | Persepolis | `c24-persepolis` | Whether Persepolis is named. |
| 28 | The wars of the successors | `c28-diadochi` | Whether the book tells the generals' wars or only the split. |
| 28 | The Seleucid Empire | `c28-seleucid-empire` | Whether the Seleucids are named (they matter again for Judas Maccabee). |
| 29 | The Jataka tales | `c29-jataka-tales` | Whether a Jataka tale is told. |
| 31 | The Roman familia | `c31-roman-family` | Whether the Roman Republic chapter describes the household. |
| 32 | Claudius Pulcher and the sacred chickens | `c32-claudius-pulcher` | Whether the sacred chickens story is told. |
| 34 | The siege of Alesia | `c34-alesia` | Whether Alesia and Vercingetorix are named. |
| 36 | Tiberius | `c36-tiberius` | Whether Tiberius is named. |
| 37 | The writing of the gospels | `c37-gospels-written` | Whether the writing of the gospels is a subject. |
| 38 | Helena | `c38-helena` | Whether Helena appears with Constantine. |
| 38 | Perpetua | `c38-perpetua` | Whether Perpetua's story is told; not among the confirmed new biographies. |
| 38 | The crisis of the third century | `c38-third-century-crisis` | Whether the chaos before Diocletian is described. |
| 42 | Orestes | `c42-orestes` | Whether Orestes is named as the last emperor's father. |
| 42 | Ravenna | `c42-ravenna` | Whether Ravenna is named as the western capital. |

## Asked as facts

Ten existing rounds now ask about the thing itself rather than by name; the reveal gives the name
(`answer`). Together with the new rounds and the recategorised ones — writing, calendars,
farming, festivals, eruptions — the "how people lived" family (`invention`, `daily-life`,
`nature`) has 36 rounds in play, and each game of ten deals three of them.

| Ch. | Prompt | Revealed as |
|---|---|---|
| 4 | Four jars for the insides of the dead | Canopic jars |
| 12 | Somersaulting over the horns of a charging bull | Bull-leaping |
| 13 | A bucket on a pole for lifting river water | The shaduf |
| 17 | An alphabet of twenty-two letters | The Phoenician alphabet |
| 17 | Purple dye from sea snails | Tyrian purple |
| 20 | Letters for vowels are written down for the first time | The Greek alphabet |
| 24 | Relay riders carry the king's messages across an empire | The Royal Road |
| 30 | A calendar that counts every day from one starting date | The Maya Long Count |
| 31 | Public baths with a furnace under the floor | The Roman baths |
| 33 | One script, one coinage, and one axle width for a whole country | The Qin standardisation |
