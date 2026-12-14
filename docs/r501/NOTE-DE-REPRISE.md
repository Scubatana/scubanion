# Note de reprise : livrables R5.01

> **Note de travail interne, pas un livrable.** À supprimer avant le rendu final du 12/12.
> Elle sert à reprendre le travail sur une autre machine, ou après une coupure.

- **Branche** : `feature/r501-charte-marketing-ux`
- **Pull request** : [#24](https://github.com/Picsou06/scubanion/pull/24)
- **Dernière mise à jour** : 14/10/2026

---

## 1. Où on en est

**Les trois livrables sont terminés**, entretiens compris. Le ZIP a été généré et
déposé sur le OneDrive universitaire. Il n'y a plus de tâche bloquante avant l'envoi.

| Livrable | Fichier | État |
| -------- | ------- | ---- |
| Charte de projet | `charte-de-projet.pdf` (14 p.) | Terminé |
| Marketing mix | `marketing-mix.pdf` (14 p.) | Terminé, prix validé par les entretiens |
| Expérience utilisateur | `experience-utilisateur.pdf` (9 p.) | Terminé, avec les résultats réels |
| Films de borne | `videos/*.mp4` | Terminé |

### Les entretiens Toolbox Persona sont faits

Neuf personnes interrogées en message privé le 14/10/2026, huit réponses
exploitables dans la cible (Damien B., 16 ans, est gardé à part). **Zone de
chevauchement : 0,99 € à 1,49 €. Prix retenu : 1,99 € le skin, accepté par 7
personnes sur 8.** Le choix d'un cran au-dessus de la zone est argumenté en
section 5 du livrable 3 ; repli prévu à 1,49 € si les cent testeurs décrochent.

Les réponses brutes et les règles de lecture sont dans
`outils/toolbox-prix.py` : c'est ce fichier qui régénère les sections 4 et 5 du
livrable 3 (la section 3, le protocole, n'est pas touchée). Pour ajouter des
entretiens plus tard, compléter la liste `ENTRETIENS`, relire les textes du
`FRAGMENT` (ils citent les chiffres en toutes lettres), puis relancer :

```bash
python docs/r501/outils/toolbox-prix.py
bash docs/r501/outils/rendre-pdf.sh experience-utilisateur
```

Sans Python sur le poste, le script passe par Docker, depuis la racine du dépôt :
`docker run --rm -v "$PWD/docs/r501:/r501" python:3-alpine python /r501/outils/toolbox-prix.py`.

La grille, les deux graphiques, les compteurs et le tableau des réponses se
recalculent seuls.

## 2. Ce qui reste, et qui n'est pas bloquant

- **Reposer les deux questions aux cent testeurs du campus** après une semaine
  d'usage (action **A6** de la charte, février 2027). Un joueur attaché à son compagnon n'a pas la
  même disposition à payer qu'un inconnu.
- **Les personas ne sont pas tous validés** : Léa est confirmée, Yanis (27 ans)
  seulement approché par Ines (24 ans, Paris), Camille (34 ans) par personne.
- **Tranché : le marché pilote est Nice**, comme dans la soutenance de management
  et d'économie de décembre. Six des huit réponses de la cible viennent des
  Alpes-Maritimes, dont quatre de Nice : l'échantillon est donc sur le territoire
  visé. La charte, le Business Model Canvas, le marketing mix et l'expérience
  utilisateur ont été mis à jour le 14/12.

## 3. Où sont les choses

```
docs/r501/
├── charte-de-projet.html / .pdf        livrable 1
├── marketing-mix.html / .pdf           livrable 2
├── experience-utilisateur.html / .pdf  livrable 3
├── assets/
│   ├── style.css                       charte graphique commune
│   └── images/                         maquettes (.png) et images des films (.jpg)
├── animations/                         sources HTML des deux films (GSAP)
├── videos/                             les deux MP4 rendus
├── outils/
│   ├── rendre-pdf.sh                   HTML -> PDF
│   ├── toolbox-prix.py                 entretiens -> sections 4 et 5 du livrable 3
│   └── capturer-videos.py              animations -> MP4
├── LISEZ-MOI.txt                       fichier joint au ZIP, pour l'enseignante
└── NOTE-DE-REPRISE.md                  ce fichier
```

Hors dépôt : le ZIP `Scubanion-R501-Scubatana.zip` et `mail-a-envoyer.txt` sont dans le
dossier parent du dépôt et dans le Drive.

---

## 4. Comment régénérer

### Les PDF

```bash
bash docs/r501/outils/rendre-pdf.sh                 # les trois
bash docs/r501/outils/rendre-pdf.sh marketing-mix   # un seul
```

Edge en mode headless applique la feuille de style d'impression. Aucune dépendance à
installer. Les polices Baloo 2 et Inter viennent de Google Fonts : **il faut une connexion
au moment du rendu**, sinon les PDF sortent avec des polices de repli.

### Les vidéos

```bash
pip install playwright
python -m playwright install chromium
python docs/r501/outils/capturer-videos.py
```

ffmpeg doit être dans le `PATH`. Compter deux à trois minutes par film : 457 images
capturées une par une, puis encodage.

### Le ZIP à envoyer

Rassembler dans un dossier `Scubanion-R501-Scubatana/` :
les trois PDF renommés `1-Charte-de-projet.pdf`, `2-Marketing-mix.pdf`,
`3-Experience-utilisateur.pdf`, le dossier `videos/` avec les deux MP4, et
`LISEZ-MOI.txt`. Puis compresser. Environ 9,7 Mo, ça passe en pièce jointe.

---

## 5. Pièges déjà rencontrés, à ne pas redécouvrir

- **Couverture pleine page** : les marges négatives ne débordent pas la boîte de page en
  impression. Il faut une page nommée : `@page cover{margin:0}` et `.page.cover{page:cover}`.
- **Colonnes CSS** : `column-count` avec une hauteur contrainte envoie le contenu
  excédentaire dans une colonne hors cadre, **sans aucun avertissement**. Les blocs de
  bas de canvas utilisent une grille `2 × 2`, pas du multi-colonnes.
- **Images** : les illustrations tirées des films sont en `.jpg` (JPEG 86 %), les captures
  d'interface en `.png`. Converti depuis des PNG de 7,7 Mo à 3,1 Mo, ce qui a divisé par
  deux le poids des PDF. Si des images sont régénérées, **penser à mettre à jour les
  extensions dans le HTML**.
- **Accents dans les noms de fichiers** : rechercher les sources par mot-clé, pas par nom
  exact. « Musée » ne se compare pas de façon fiable entre Git Bash et Python sous Windows.
- **Backticks dans un `python -c "..."`** sous Git Bash : ils sont interprétés par le
  shell. Passer par un fichier `.py` ou un heredoc `<<'EOF'` pour tout texte contenant des
  backticks.
- **Sauts de page du livrable 3** : la grille et le premier graphique ouvrent une
  page à eux (`break-before:page` sur « La grille »), de même que les enseignements.
  Si des entretiens s'ajoutent, vérifier que le tableau des réponses et la carte des
  décisions tiennent encore sur la page de la section 4.

---

## 6. Décisions en attente, côté projet

Elles ne bloquent pas les livrables R5.01, mais elles figurent dans la charte et dans le
plan d'action.

- **`D3`** (microcontrôleur) : **échéance 17/10**, et il faut commander le matériel le
  jour même. `D2` (identification à la borne) a été tranchée le 13/10 : le téléphone lit
  un jeton signé par la borne. C'est le chemin critique : la borne porte
  6 exigences *Must* sur 18 et n'est pas commencée. Action **A1**, responsable Shaleena.
- **K4, l'équilibre des contributions Git**, est hors cible : 47, 13, 1 et 0 commits selon
  les membres. Git étant noté individuellement, c'est le risque **R1** de la charte,
  classé IV.
- **Objectif O3** : 2 lettres d'intention et 20 testeurs avant le 29/11. Rien n'est
  commencé. Action **A6**.

---

## 7. Si on reprend avec Claude Code

Lui donner comme contexte : cette note, puis `docs/r501/charte-de-projet.html` et
`docs/r501/experience-utilisateur.html`. Préciser que la structure de la charte vient du
cours (parties 4 et 5 du PDF « SEANCE 3 et 4 »), que **la charte de projet est la partie 4
du cours et non le plan d'action**, et que c'est précisément l'erreur de la première
version.

Les deux PDF de cours sont dans le dossier Téléchargements de la machine personnelle.
Pages utiles : **3 à 8** pour la charte, **9 à 12** pour les risques, **21 à 33** pour le
plan d'action et les indicateurs, **139 à 150** pour le marketing mix, **145** pour la
Toolbox Persona.
