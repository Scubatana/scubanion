# Matériel des bornes

Ce document décrit le matériel d'une borne : les composants choisis et pourquoi, la commande, le branchement et les vérifications à faire à la réception (BOR-01, décision `D3` du [cahier des charges](cahier-des-charges.md)). Le protocole entre la borne et l'API (jeton, messages MQTT) est dans [mqtt.md](mqtt.md).

Prix et stocks relevés le 16/10/2026.

## En résumé

Une borne, c'est un **ESP32 avec écran tactile**, un **tag NFC dynamique** que le téléphone lit, une **horloge** qui garde l'heure sans réseau et un **anneau de LED** autour de la zone de scan.

```mermaid
flowchart LR
  ESP["Carte ESP32 + écran 2,8 pouces<br/>(Freenove)"]
  NFC["Tag NFC dynamique<br/>ST25DV16K"]
  RTC["Horloge DS3231"]
  LED["Anneau 24 LED<br/>WS2812"]
  TEL["Téléphone du joueur"]
  BROKER["Broker MQTT"]
  ESP -->|I2C : écrit le jeton| NFC
  NFC -->|GPO : téléphone arrivé ou reparti| ESP
  ESP <-->|I2C : heure| RTC
  ESP -->|signal| LED
  NFC -.->|NFC : jeton signé| TEL
  ESP <-->|Wi-Fi : etat, affichage| BROKER
```

L'ESP32 garde toujours un jeton prêt dans la puce NFC, que le téléphone lit comme un tag ordinaire, et en écrit un nouveau dès que le téléphone repart (voir [mqtt.md](mqtt.md)). L'anneau se remplit pendant le scan, et l'écran affiche la réponse du serveur reçue en MQTT.

## Choix des composants

### Microcontrôleur : ESP32 (décision `D3`)

| Option | Verdict |
| ------ | ------- |
| **ESP32** | **Retenu.** Wi-Fi intégré pour le MQTT (BOR-03), peu cher, sobre en énergie. Se programme avec le framework Arduino ou ESP-IDF. |
| Arduino Uno | Écarté : pas de réseau sans module, et pas assez de mémoire pour la bibliothèque NFC de ST. |
| Raspberry Pi | Écarté : plus cher, plus gourmand, un système Linux complet pour un besoin simple. |

La carte choisie est une **Freenove ESP32 avec écran tactile résistif de 2,8 pouces** (240 × 320, puce d'écran ST7789). L'écran affiche la récompense (BOR-04) et le tactile servira aux jeux et énigmes (BOR-06). Elle correspond à la carte « 2.8inch ESP32-32E » documentée sur [LCDwiki](https://www.lcdwiki.com/2.8inch_ESP32-32E-7789). Son **port SPI** expose quatre broches libres quand la carte microSD n'est pas utilisée : deux servent à l'I2C, une à l'anneau de LED.

### NFC : un tag dynamique, pas un lecteur

Avec `D2`, c'est le **téléphone qui lit la borne**. La borne doit donc se comporter comme un tag NFC dont le contenu change après chaque scan.

| Option | Verdict |
| ------ | ------- |
| **Tag NFC dynamique ST25DV** | **Retenu.** Une vraie puce de tag (ISO 15693, NFC Forum Type 5) que l'ESP32 réécrit en I2C. Le téléphone y voit un tag standard. La puce signale aussi l'arrivée et le départ d'un téléphone sur sa broche GPO, ce qui déclenche l'animation et l'écriture du jeton suivant. |
| Lecteur PN532 en émulation de tag | Écarté : fonctionne, mais fragile avec Android (émulation à relancer après chaque lecture, délais capricieux). |
| Lecteur RC522 | **Incompatible** : il ne sait que lire, il ne peut pas émuler un tag. C'est pourtant le lecteur des kits Arduino : ne pas le commander. |

Le module retenu est l'**Adafruit ST25DV16K** (réf. 4701), en STEMMA QT / Qwiic : il se branche sans soudure.

**Détecter le téléphone.** La broche GPO du module descend brièvement à 0 quand un téléphone entre dans le champ NFC et quand il en sort (bits `GPO_EN` et `FIELD_CHANGE_EN` du registre `GPO1`, `0x88`, la valeur d'usine). Elle est branchée sur IO35, le troisième fil du port Input pin (voir le [brochage](#brochage-de-la-carte)). C'est une sortie à drain ouvert et IO35 n'a pas de résistance de tirage interne : la résistance de 10 kΩ entre la GPO et le 3,3 V est obligatoire.

La GPO sert de réveil, l'état du champ se lit toujours dans le bit `FIELD_ON` du registre `EH_CTRL_Dyn` (`src/main.cpp`, `src/tag_field.cpp`, `lib/presence`) :

- au repos, l'ESP32 ne lit `FIELD_ON` qu'une fois par seconde, par sécurité si une impulsion était manquée ;
- une impulsion sur IO35 (interruption sur front descendant) le fait passer à une lecture toutes les 100 ms pendant au moins une seconde, et tant que le téléphone est là ;
- le téléphone est considéré reparti après **2 secondes** sans champ (`LEAVE_DELAY_MS`), puis la borne écrit le jeton suivant ;
- si la puce ne répond plus du tout en I2C pendant **10 secondes** alors qu'un téléphone était posé (`SILENCE_DELAY_MS`), la visite est terminée quand même, pour ne pas rester bloqué sur un ancien jeton.

Mesuré sur la carte (29/11/2026) : `EH_CTRL_Dyn` passe de `0x08` à `0x0C` quand un téléphone est posé. Pendant qu'il lit, la puce refuse souvent l'I2C (lecture ignorée), et le téléphone coupe parfois son champ une seconde environ, d'où le délai de 2 secondes. Le 15/12/2026, montage sur breadboard : IO35 reste à 1 au repos (200 lectures sur 200) et la GPO a donné 23 impulsions en quelques passages de téléphone, plusieurs par passage puisque le champ clignote. Firmware 0.6.0 : 5 passages, 5 fois « Téléphone posé » puis « Téléphone reparti » et un nouveau jeton.

### Horloge : DS3231 Adafruit

Le jeton contient l'heure du scan, et l'API refuse un jeton de plus de 24 h ou daté de plus de 5 minutes dans le futur. L'horloge interne de l'ESP32 repart de zéro à chaque coupure de courant et ne retrouve l'heure que par NTP, donc avec du Wi-Fi. Sans horloge sauvegardée, une borne qui redémarre sans réseau produit des jetons tous refusés.

Le **DS3231** garde l'heure grâce à sa pile (précision d'environ une minute par an). Au démarrage, la borne lit l'heure dans le DS3231 ; dès que le Wi-Fi est là, elle la corrige par NTP. C'est ce qui permet le mode hors ligne (BOR-09).

Dans le firmware (`lib/rtc` et `src/main.cpp`) :

- au démarrage, la borne lit le registre d'état du DS3231. Si son oscillateur ne s'est pas arrêté depuis le dernier réglage (bit `OSF` à 0), elle reprend son heure (en UTC) et écrit aussitôt un jeton, sans attendre le Wi-Fi ;
- à chaque synchronisation NTP (au démarrage, puis toutes les heures), elle recopie l'heure dans le DS3231 et efface le bit `OSF`. Le réglage est fait dans `loop()`, jamais pendant l'écriture du tag NFC, qui partage le bus I2C ;
- un DS3231 absent, à la pile vide ou jamais réglé ne bloque rien : la borne attend NTP, comme sans horloge ;
- la même heure sert à vérifier le certificat du broker en TLS : une borne qui redémarre se reconnecte sans attendre NTP.

La conversion des registres (BCD, mode 12 ou 24 h, bit du siècle, dates impossibles) est testée sur le poste : `pio test -e native -f test_rtc`.

Toute l'heure de la borne est en UTC, avec ou sans Wi-Fi (`configTime(0, 0, …)`), et le jeton porte un temps Unix, sans fuseau : c'est l'API qui affiche l'heure de Paris. Il ne faut donc jamais régler le DS3231 à la main en heure locale.

**Vérifié sur la carte** (29/11/2026, pile neuve) : au premier démarrage, `Heure du DS3231 perdue ou jamais réglée`, puis réglage par NTP. Au démarrage suivant sans Wi-Fi, `Heure reprise du DS3231` et un jeton écrit dans le tag dès la première seconde, à la bonne heure.

Le module retenu est l'**Adafruit DS3231 Precision RTC** (réf. 5188), et non un module générique, pour deux raisons :

- les modules DS3231 génériques embarquent une mémoire AT24C32 à l'adresse I2C `0x57`, **la même que l'adresse système de la puce NFC**. Il faudrait un pont de soudure pour la déplacer ;
- leur circuit de recharge essaie de recharger une pile qui ne l'est pas.

### Anneau de LED : générique

Un anneau de 24 LED WS2812 entoure la zone de scan : il montre où poser le téléphone et se remplit pendant le scan. Un modèle générique suffit : la WS2812 est un composant standard, sans adresse ni pile, et une panne de l'anneau n'empêche pas la borne de valider les passages.

L'anneau est piloté directement par une broche de l'ESP32. Il est alimenté en 5 V **à travers une diode 1N4001** : la tension de l'anneau descend à environ 4,3 V, ce qui lui permet de comprendre le signal en 3,3 V de l'ESP32.

Ce qu'il affiche (`lib/ring` pour les couleurs, testé en natif ; `src/ring_leds.cpp` pour l'envoi, bibliothèque Adafruit NeoPixel, ordre GRB) :

| Moment | Anneau |
| ------ | ------ |
| Accueil | bleu doux qui « respire », un cycle en 4 s, sans s'éteindre |
| Écran au repos (2 minutes sans passage) | veilleuse bleue fixe, nettement plus faible |
| Téléphone posé | se remplit LED par LED en 1,5 s, puis reste plein tant que le téléphone est là |
| Réponse du serveur | tout vert (`rewarded`) ou tout orange (`already_rewarded`) pendant les 8 s de l'affichage, puis fondu d'une seconde vers l'accueil |

Chaque image passe par un plafond de courant : le firmware estime le courant de l'anneau (environ 20 mA par couleur allumée à fond, plus 1 mA par LED) et assombrit l'image si elle dépasse 350 mA. Les couleurs choisies restent dessous anneau plein, le plafond ne sert que de garde-fou.

### Alimentation

Le seul 5 V de la carte sort par son port Serial, qui passe par les pistes de la carte : on n'y branche pas l'anneau, qui peut tirer jusqu'à 1 A à pleine luminosité. Un **chargeur USB à deux ports** alimente la carte d'un côté (câble USB-C fourni) et l'anneau de l'autre, par un **adaptateur USB vers bornier à vis**.

## Commande pour une borne

**Kiwi Electronics**

| # | Composant | Réf. | Qté | Prix | Lien |
| - | --------- | ---- | --- | ---- | ---- |
| 1 | Module NFC Adafruit ST25DV16K, STEMMA QT | Adafruit 4701 | 1 | 4,55 € | [lien](https://www.kiwi-electronics.com/en/adafruit-st25dv16k-i2c-rfid-eeprom-breakout-stemma-qt-qwiic-10409) |
| 2 | Horloge Adafruit DS3231 Precision RTC, STEMMA QT | Adafruit 5188 | 1 | 15,59 € | [lien](https://www.kiwi-electronics.com/en/adafruit-ds3231-precision-rtc-stemma-qt-20019) |
| 3 | Pile CR1220, pour l'horloge | CR1220 | 1 | 2,75 € | [lien](https://www.kiwi-electronics.com/en/cr1220-battery-750) |
| 4 | Câble STEMMA QT vers broches mâles, 150 mm | Adafruit 4209 | 1 | 1,14 € | [lien](https://www.kiwi-electronics.com/en/stemma-qt-qwiic-jst-sh-4-pin-to-premium-male-headers-cable-150mm-long-10386) |
| 5 | Câble STEMMA QT vers prises femelles, 150 mm (inutile : les câbles fournis avec la carte finissent en prises femelles) | Adafruit 4397 | 1 | 1,14 € | [lien](https://www.kiwi-electronics.com/en/stemma-qt-qwiic-jst-sh-4-pin-cable-with-premium-female-sockets-150mm-long-10388) |
| 6 | Câble STEMMA QT court, 50 mm (NFC vers horloge) | Adafruit 4399 | 1 | 1,14 € | [lien](https://www.kiwi-electronics.com/en/stemma-qt-qwiic-jst-sh-4-pin-cable-50mm-long-10390) |
| 7 | Diodes 1N4001, lot de 10 | 1N4001 | 1 lot | 1,19 € | [lien](https://www.kiwi-electronics.com/en/1n4001-diode-10-pack-395) |
| 8 | Fils Dupont, 40 fils mâle/mâle, 20 cm | Premium Jumperwires | 1 lot | 2,99 € | [lien](https://www.kiwi-electronics.com/en/premium-jumperwires-ribbon-40-wires-m-m-20cm-363) |
| 9 | Fils Dupont, 40 fils mâle/femelle, 20 cm | Premium Jumperwires | 1 lot | 2,99 € | [lien](https://www.kiwi-electronics.com/en/premium-jumperwires-ribbon-40-wires-m-f-20cm-364) |

Total : 33,48 €, plus les frais de port (à partir de 7,19 €).

**Amazon**

| # | Composant | Réf. | Qté | Prix | Lien |
| - | --------- | ---- | --- | ---- | ---- |
| 10 | Carte Freenove ESP32, écran tactile 2,8" (câble USB-C, deux câbles 4 broches et un câble 2 broches fournis) | B0GVXBDFXV | 1 | 17,95 € | [lien](https://www.amazon.fr/dp/B0GVXBDFXV) |
| 11 | Anneau LED Tyenaza, 24 LED WS2812, 65 mm | B09V2T6WQ6 | 1 | 7,99 € | [lien](https://www.amazon.fr/dp/B09V2T6WQ6) |
| 12 | Chargeur secteur USB 2 ports, 12 W (5 V, 2,4 A) | B0DQPPV3YQ | 1 | 7,98 € | [lien](https://www.amazon.fr/dp/B0DQPPV3YQ) |
| 13 | QWORK, adaptateur USB-A vers bornier à vis (lot mâle et femelle) | B09RDVKPFJ | 1 lot | 6,98 € | [lien](https://www.amazon.fr/dp/B09RDVKPFJ) |

**Pour une deuxième borne**, reprendre une fois les lignes 1 à 4, 6 et 10 à 12. Les lignes 7 à 9 et 13 sont des lots qui suffisent pour deux bornes (seul l'adaptateur QWORK mâle sert).

**Déjà disponible** : fer à souder, étain et multimètre au FabLab.

**À prévoir en plus** : une **résistance de 10 kΩ** pour la broche GPO (obligatoire, voir [Montage](#montage)), à prendre au FabLab ou dans un lot de résistances. Pour la [variante sur breadboard](#variante-sur-breadboard), une breadboard demi-taille.

Rien d'autre à acheter : le port Input pin a 4 broches, et le second câble 4 broches fourni s'y branche.

## Brochage de la carte

Relevé sur la carte reçue (sérigraphie « ESP32-32E », 2,8", 240×320), qui correspond à la [fiche technique LCDwiki](https://www.lcdwiki.com/res/E32R28T-1/E32R28T-1_E32N28T-1_Specification_V1.0.pdf). Les connecteurs sont des **MX1.25** (pas de 1,25 mm, sans languette de verrouillage), et les câbles fournis finissent en **prises Dupont femelles**.

| Port | Broches, dans l'ordre de la sérigraphie | Usage dans la borne |
| ---- | ------- | ------------------- |
| SPI (4 broches) | IO23 (MOSI), IO19 (MISO), IO18 (SCK), IO27 (CS), partagées avec la microSD | IO27 : SDA · IO18 : SCL · IO23 : anneau de LED · IO19 : libre |
| Input pin (4 broches) | 3,3 V, IO35 (entrée seulement), broche sans inscription, GND | 3,3 V et GND des modules I2C · IO35 : GPO du module NFC · la 3e broche reste libre |
| Serial (4 broches) | RXD (IO3), TXD (IO1), GND, 5 V | non utilisé |
| Haut-parleur, batterie (2 broches) | | non utilisés |
| USB-C | 5 V, puce USB CH340C | alimentation et programmation |

La microSD ne doit pas être utilisée : elle partage les broches du port SPI. Le rétroéclairage de l'écran est sur IO21.

### Adresses I2C

| Module | Adresses |
| ------ | -------- |
| ST25DV (NFC) | `0x53` (mémoire utilisateur), `0x57` (mémoire système) |
| DS3231 (horloge) | `0x68` |

Aucun conflit. Ne pas ajouter de module DS3231 générique sans déplacer l'adresse de sa mémoire (voir plus haut).

## Montage

```mermaid
flowchart LR
  subgraph carte["Carte Freenove"]
    SPI["Port SPI"]
    IN["Port Input pin"]
    USBC["USB-C"]
  end
  subgraph chargeur["Chargeur 2 ports"]
    P1["Port 1"]
    P2["Port 2"]
  end
  NFC["Module NFC"]
  RTC["Horloge"]
  LED["Anneau de LED"]
  QW["Adaptateur QWORK<br/>(bornier à vis)"]
  D["Diode 1N4001"]

  SPI -->|"IO27 : SDA, IO18 : SCL<br/>(câble 4 broches fourni + câble 4209)"| NFC
  IN -->|"3,3 V, GND, IO35 : GPO<br/>(second câble 4 broches fourni)"| NFC
  NFC -->|câble STEMMA QT 50 mm| RTC
  SPI -->|IO23 : DI| LED
  P1 -->|câble USB-C fourni| USBC
  P2 --> QW
  QW -->|"borne +"| D -->|5 V| LED
  QW -->|"borne −"| LED
  QW -->|"borne − : masse commune"| NFC
```

Fil par fil :

| De | Vers | Remarque |
| -- | ---- | -------- |
| Port SPI, IO27 | SDA de la chaîne I2C (fil bleu du câble 4209) | la broche mâle du câble 4209 s'enfonce dans la prise femelle du câble fourni |
| Port SPI, IO18 | SCL de la chaîne I2C (fil jaune) | |
| Port Input pin, 3,3 V | 3,3 V de la chaîne I2C (fil rouge) | |
| Port Input pin, GND | GND de la chaîne I2C (fil noir) | |
| Port Input pin, IO35 | Broche GPO du module NFC | plus une **résistance de 10 kΩ entre GPO et Vin** du module (3,3 V), obligatoire : voir plus bas |
| Module NFC | Horloge | câble STEMMA QT 50 mm |
| Port SPI, IO23 | Anneau, pastille DI (ou DIN, IN) | |
| QWORK, borne + | Diode, patte **sans** anneau gris | la patte se serre directement dans le bornier |
| Diode, patte **avec** anneau gris | Anneau, pastille 5V | soudure |
| QWORK, borne − | Anneau, pastille GND | soudure côté anneau |
| QWORK, borne − | Broche GND du module NFC (fil Dupont mâle/femelle) | **masse commune** : le module est relié au GND de la carte par la chaîne I2C. Sans elle, l'anneau ne comprend pas le signal |

**La résistance de GPO est obligatoire.** GPO est une sortie à drain ouvert : la puce ne fait que la tirer à 0. Le guide Adafruit du module demande une résistance de tirage externe de plus de 4,7 kΩ, et IO35 n'en a pas en interne. Sans elle, IO35 lit 0 en permanence (mesuré le 15/12/2026 avec le fil IO35 débranché). La souder entre les pastilles GPO et Vin du module, qui reçoit déjà le 3,3 V par le câble STEMMA QT.

**Variante pour la masse commune, sans souder de broche GND sur le module NFC** : la prendre sur la broche GND du port Serial de la carte. Toutes les GND de la carte sont reliées, c'est la même masse. Il faut alors un **troisième câble MX1.25 4 broches vers Dupont femelles**, à acheter : les deux câbles 4 broches fournis sont déjà sur les ports SPI et Input pin, et le câble 2 broches ne rentre pas dans une prise 4 broches. Seule la broche GND de ce câble sert, avec un fil Dupont mâle/mâle vers la borne − du QWORK. La broche GPO du module NFC reste à souder dans les deux cas. Choix à faire au montage, une fois tous les composants en main.

**Bornier QWORK** : 5 bornes à vis, marquées `S`, `+`, `D−`, `D+`, `−` sur l'adaptateur. `+` est le 5 V, `−` la masse ; `S` (blindage), `D−` et `D+` ne servent pas. Le bornier vert se déboîte pour visser tranquillement, et ne se remet que dans un sens. Une broche Dupont mâle se serre directement sous une vis : pas besoin de dénuder.

La pastille DO (ou DOUT, OUT) de l'anneau ne sert pas : elle chaîne un autre anneau.

Les couleurs des câbles STEMMA QT suivent la convention Qwiic : noir GND, rouge 3,3 V, bleu SDA, jaune SCL. Celles des câbles fournis avec la carte (rouge, noir, jaune, vert) ne suivent pas forcément une convention : **vérifier chaque fil avec le brochage avant de brancher**.

### À souder

| Soudure | Difficulté |
| ------- | ---------- |
| 3 fils sur les pastilles de l'anneau (5V, GND, DI) | Facile |
| Fil du 5 V sur la patte de la diode | Facile |
| Broches mâles sur les pastilles GPO et GND du module NFC (barrette au pas de 2,54 mm), pour y brancher les prises femelles. Chaque broche sur sa pastille, **sans pont d'étain entre les deux** : à vérifier au multimètre, en mode continuité, qu'elles ne sont pas reliées. GPO seule avec la variante du port Serial | Facile |
| Résistance de 10 kΩ entre les pastilles GPO et Vin du module, couchée sous le module : une patte dans le trou Vin, l'autre soudée avec la broche GPO | Facile |

Rien n'est soudé sur la carte ESP32.

### Variante sur breadboard

Montage en place sur la carte de test depuis le 15/12/2026. Le module NFC reste collé contre le bois, relié à une breadboard demi-taille par trois fils Dupont mâle/femelle : la résistance, la diode et la masse commune s'y enfichent au lieu de se souder. Il ne reste à souder que trois broches sur le module (Vin, GPO, GND) et les trois fils de l'anneau.

| Quoi | Où |
| ---- | -- |
| Fil de Vin du module | une colonne de la breadboard (jamais un rail) |
| Fil de GPO du module | une autre colonne |
| Résistance de 10 kΩ | entre ces deux colonnes |
| Fil IO35 (port Input pin) | la colonne de GPO |
| Fil GND du module | rail − |
| Diode | patte sans anneau dans le rail +, patte à l'anneau gris dans une colonne libre |
| Fil 5V de l'anneau | la colonne de la diode |
| Fil GND de l'anneau | rail − |
| QWORK, bornes + et − | rails + et −, avec un fil mâle/mâle serré sous chaque vis |
| Fil DI de l'anneau | directement dans la prise IO23 du câble SPI |

Le rail + porte le **5 V** : le fil de Vin (3,3 V) ne doit jamais y aller. Sur une breadboard dont les rails − du haut et du bas ne sont pas reliés, ajouter un fil entre les deux. Une breadboard tient moins bien qu'une soudure : un bout d'adhésif sur les fils les empêche de sortir si on cogne la borne.

## Alimentation et installation

| Élément | Consommation estimée |
| ------- | -------------------- |
| Carte (ESP32 avec Wi-Fi, écran) | 0,3 à 0,5 A |
| Anneau, luminosité bridée dans le code (plafond de 350 mA estimés) | 0,03 A en veilleuse, 0,35 A au plus |
| Modules NFC et horloge | quelques mA |

Le tout reste sous 1 A, pour 2,4 A disponibles.

Le chargeur reste **près de la borne** (dans la boîte ou fixé derrière) et une **rallonge secteur** va jusqu'à la prise. Ne pas laisser le chargeur au sol avec de longs câbles USB : la tension chute et l'ESP32 et les LED deviennent instables. Dans la boîte, laisser un peu d'air autour du chargeur et une encoche pour le câble de la rallonge.

Pour une démonstration, le Wi-Fi de l'IUT (eduroam, WPA2-Entreprise) est mal géré par l'ESP32 : utiliser un partage de connexion depuis un téléphone, **en 2,4 GHz** (l'ESP32 ne capte pas le 5 GHz).

## Boîtier

Découpe laser dans du bois de 3 mm par l'IUT ou potentiel accès au FabLab.

- **Le NFC passe à travers 3 mm de bois**, pas à travers le métal. Coller le module contre la face intérieure, sans espace d'air, au centre de l'anneau.
- **L'anneau ne doit pas recouvrir le module NFC** : son circuit en cuivre gênerait l'antenne.
- Une fente en forme d'anneau laisse passer la lumière. **Garder 3 ou 4 ponts** dans la découpe, sinon le disque central tombe. Un papier calque ou un plexiglas dépoli derrière la fente donne un halo continu au lieu de 24 points.
- Prévoir la fenêtre de l'écran, l'accès au port USB-C pour reprogrammer la carte et une zone « pose ton téléphone ici » bien visible.

## Protéger la puce NFC

Sortie d'usine, le ST25DV est un tag **ouvert** : n'importe quel téléphone peut réécrire sa mémoire en NFC, par exemple avec l'appli NFC Tools, et ses mots de passe valent tous zéro. Sans protection, quelqu'un pourrait remplacer l'adresse de la borne par un lien vers un faux site, que les joueurs suivants ouvriraient en scannant, ou modifier la configuration de la puce.

Le téléphone n'a besoin que de lire. Le firmware règle donc la puce en I2C, au premier démarrage (`src/tag_lock.cpp`, `lib/st25dv`) :

| # | Réglage | Registre | Effet |
| - | ------- | -------- | ----- |
| 1 | Ouvrir une session de sécurité I2C avec le mot de passe d'usine (8 octets à zéro) | `I2C_PWD` (`0x0900`) | autorise l'écriture des registres système |
| 2 | Remplacer le mot de passe I2C | `I2C_PWD` | le nouveau est **dérivé du secret de la borne** (HMAC-SHA256 du texte `nfc-i2c`, 8 premiers octets), comme le mot de passe MQTT : rien de plus à enregistrer |
| 3 | Étendre la zone 1 à toute la mémoire | `ENDA1` (`0x0005`), calculé depuis `MEM_SIZE` (`0x0014`) : `0x3F` pour 2 Ko | sinon la fin de la mémoire resterait dans des zones non protégées. Les fins de zones doivent rester croissantes : `ENDA3` et `ENDA2` sont remontées d'abord si besoin. `ENDA1` n'est jamais réduite |
| 4 | Interdire l'écriture NFC de la zone 1, la lecture restant libre | `RFA1SS` (`0x0004`) = `0x0C` : `RW_PROTECTION_A1` = `11`, sans mot de passe NFC | le téléphone ne peut plus que lire ; l'ESP32 écrit toujours le jeton en I2C |
| 5 | Activer l'impulsion GPO à chaque changement de champ | `GPO1` (`0x0000`), bits `0x88` | réglage d'usine, remis s'il a été changé ; pris en compte à la coupure de courant suivante |
| 6 | Verrouiller la configuration côté NFC | `LOCK_CFG` (`0x000F`) = `1` | plus aucun registre système n'est modifiable en NFC, même avec un mot de passe NFC |
| 7 | Refermer la session en présentant un faux mot de passe | `I2C_PWD` | la configuration n'est plus modifiable en I2C sans le mot de passe de la borne |

À chaque démarrage, le firmware présente le mot de passe de la borne (ou celui d'usine la première fois), relit `ENDA1`, `RFA1SS`, `GPO1` et `LOCK_CFG`, et ne réécrit que ce qui manque. Sur la puce de test (15/12/2026), tout était déjà bon (`ENDA1` = `ENDA2` = `ENDA3` = `0x3F`, `GPO1` = `0x88`) : aucune écriture. Si la puce ne répond pas (absente, ou un téléphone dessus), il réessaie toutes les 30 secondes. Adresses et format des commandes (mot de passe, code `0x09` pour l'ouvrir, `0x07` pour le changer, mot de passe à nouveau) repris du pilote de ST, `stm32duino/ST25DV`.

Le mot de passe I2C dépend du secret : si on change le secret d'une borne déjà protégée, la protection reste en place, mais le firmware ne peut plus la modifier (il le signale dans le journal).

L'en-tête du tag annonce aussi l'écriture comme interdite (`E1 43 40 01`, voir [mqtt.md](mqtt.md)) : NFC Tools affiche « Écriture possible : Non » et n'essaie pas.

**Vérifié sur la carte** (29/11/2026) : après le premier démarrage, `RFA1SS` = `0x0C`, `LOCK_CFG` = `1`, session refermée ; le mot de passe d'usine est refusé et celui de la borne accepté. NFC Tools lit toujours le tag, mais une écriture depuis le téléphone échoue (« Erreur d'écriture ») et la mémoire garde le jeton de la borne. L'ESP32, lui, continue d'écrire un nouveau jeton.

## Vérifications à la réception

- [x] **Brochage de la carte** : relevé sur la sérigraphie, voir [Brochage de la carte](#brochage-de-la-carte).
- [x] **Câbles fournis** : MX1.25 vers prises Dupont femelles, deux de 4 broches et un de 2 broches. Le câble 4209 convient, et il n'y a pas de câble 3 broches à commander.
- [x] **USB** : la carte apparaît sous Windows comme `USB\VID_1A86&PID_7523` (CH340). Sans pilote, elle reste en erreur dans le Gestionnaire de périphériques : installer le pilote CH340 de WCH, puis elle apparaît comme port COM.
- [x] **Module NFC** : pastille GPO sur la rangée du bas, sans résistance de tirage (guide Adafruit) : la résistance de 10 kΩ est à ajouter.
- [ ] **Anneau** : compter 24 LED, repérer les pastilles 5V, GND et DI.
- [ ] **Chargeur** : logo CE.
- [ ] **Bornier QWORK** : au multimètre, environ 5 V entre les bornes `+` et `−`, chargeur branché, puis environ 4,3 V après la diode. C'est cette mesure qui identifie les bornes si les marquages sont illisibles.
- [ ] **Pile CR1220** en place dans l'horloge.
