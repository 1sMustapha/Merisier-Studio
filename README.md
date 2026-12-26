# Merisier Studio – Modélisation Merise

**Merisier Studio** est un éditeur de modélisation Merise qui fonctionne entièrement dans le navigateur. Il permet de créer des modèles de données, de les transformer en tables et de générer un script SQL.

## Commandes d'installation et de lancement

```bash
# Installer les bibliothèques nécessaires au projet
npm install

# Lancer le projet en mode développement
npm run dev

# Construire la version de production (un seul fichier HTML)
npm run build

# Prévisualiser la version de production
npm run preview

# Lancer les tests
npm test
```

Le projet demande Node.js (version 18 ou plus récente).

## Aperçu du projet

### Dictionnaire de données

![Dictionnaire de données](screenshots/dictionnaire.webp)

### Modèle Conceptuel de Données (MCD)

![MCD en thème clair](screenshots/mcd.webp)

![MCD en thème sombre](screenshots/mcd-sombre.webp)

### Modèle Logique de Données (MLD)

![MLD](screenshots/mld.webp)

### Génération SQL

![Page SQL](screenshots/sql.webp)

## Informations sur le projet

- Technologies : TypeScript (strict), React, Vite, `@xyflow/react`, Zustand, CSS simple.
- La construction produit un seul fichier `dist/index.html` qui contient tout (HTML, CSS et JavaScript). L'application fonctionne donc sans connexion Internet.
- L'interface est disponible en trois langues : français, arabe (de droite à gauche) et anglais.
- Deux thèmes de couleurs sont disponibles : clair et sombre.
- Le projet enregistre le travail automatiquement dans le navigateur de l'utilisateur (`localStorage`).

## Rôle du projet

Le projet est un outil de modélisation de bases de données selon la méthode Merise :

1. L'utilisateur dessine le Modèle Conceptuel de Données (MCD).
2. L'application transforme le MCD en Modèle Logique de Données (MLD) automatiquement.
3. L'application génère un script SQL à partir des tables.
4. L'utilisateur peut exporter, imprimer et partager le projet.

## Fonctionnalités

### Modèle Conceptuel de Données (MCD)

- Ajouter des entités, des associations et des attributs.
- Définir le type de chaque attribut (identifiant, simple, ...), sa taille et sa formule.
- Relier les entités aux associations et définir les cardinalités.
- Déplacer et redimensionner les éléments, avec zoom et défilement.
- Barre d'outils latérale pour ajouter, supprimer et annuler.

### Modèle Logique de Données (MLD)

- Transformation automatique du MCD en tables.
- Affichage des tables avec leurs colonnes et leurs clés (clé primaire et clé étrangère).
- Dessin des liens entre les tables.

### Génération et export

- Génération d'un script SQL avec `CREATE TABLE`, les clés et les relations.
- Dictionnaire de données : affichage, export et impression.
- Enregistrement et ouverture du projet avec un fichier `.mcd`.
- Import des anciens fichiers `.mcd`.
- Export des modèles en PNG et en PDF, et impression.

### Confort d'utilisation

- Interface adaptée au téléphone, à la tablette et à l'ordinateur.
- Sur ordinateur : flèches de défilement fixes dans la barre de propriétés pour parcourir les éléments.
- Sur appareils tactiles : défilement par glissement.
- Avertissement avant de supprimer un travail non enregistré.

## Structure du projet

```text
.
├── index.html            page de l'application
├── package.json          bibliothèques et commandes
├── vite.config.ts        configuration de Vite
├── tsconfig.json         configuration de TypeScript
├── scripts/              scripts de génération du CSS et des traductions
├── screenshots/          images de l'aperçu du projet
├── src/
│   ├── App.tsx           structure générale de l'interface
│   ├── components/       composants de l'interface (barre d'outils, modèles, boîtes de dialogue...)
│   ├── lib/              logique : MCD, MLD, SQL, export, traduction, rendu
│   ├── store/            gestion de l'état (Zustand)
│   ├── styles.css        styles ajoutés
│   └── source.css        styles d'origine
└── tests/                tests de parité
```
