# Spécifications Techniques : Moteur de Simulation Biologique (ENVU)

## 1. Objectif

Développer un calculateur en JavaScript capable de simuler l'éradication d'une colonie de rats sur un nombre variable de jours (par défaut 21 jours) en comparant deux stratégies (AVK vs HRP). Le moteur doit intégrer les comportements biologiques réels (Néophobie, Hiérarchie, Stop-Feeding).

## 2. Inputs du Système

### A. Configuration Initiale (Fixe)

- `initialPopulation`: 20 rats
- `dominanceRatio`: 0.3 (30% dominants, 70% subordonnés)
- `ratWeight`: 300g (poids moyen d'un rat)
- `foodCompetition`: 0.5 (50% de compétition alimentaire)
- `baseDailyConsumption`: 10g (10% du poids du rat, soit `ratWeight * 0.1`)
- `dailyFoodNeed`: 15g d'appât par rat (après déduction de la compétition alimentaire)
  - Formule : `dailyFoodNeed = baseDailyConsumption / (1 - foodCompetition)` = 10g / 0.5 = 15g
- `neophobiaDays`: 3 jours (Consommation = 0)
- `numBaitStations`: 10 (nombre de stations d'appât)
- `quantityPerStation`: 100g (quantité initiale par station)
- `tokenWeight`: 20g (poids d'un token/sachet - **Note : tokens = sachets**)

### B. Paramètres Produits

| Paramètre | AVK (Anticoagulant) | HRP (Harmonix) |
|-----------|---------------------|----------------|
| LethalDose | 60g | 15g |
| DeathDelay | 7 jours | 3 jours |
| StopFeeding | False | True |

### C. Actions Utilisateur (Variables)

- `numBoxes`: Nombre de boîtes posées
- `sachetsPerBox`: Nombre de sachets par boîte
- `gramsPerSachet`: Poids d'un sachet (ex: 20g)

**Total Initial Stock** = `numBoxes * sachetsPerBox * gramsPerSachet`

### D. Calculs de tokens/sachets

**Note :** Les tokens correspondent aux sachets. On peut utiliser indifféremment les deux termes.

**Calculs de base :**
- `tokensPerStation = quantityPerStation / tokenWeight` = 100g / 20g = 5 tokens/sachets
- `totalTokens = numBaitStations * tokensPerStation` = 10 * 5 = 50 tokens/sachets
- `tokensConsumed = consumption / tokenWeight`

**Conversion consommation → tokens :**
- `tokensConsumed = ROUNDDOWN(consumption / tokenWeight, 0)`
- Exemple : `tokensConsumed = ROUNDDOWN(150g / 20g, 0) = 7 tokens`

**Conversion tokens → consommation :**
- `consumption = tokensConsumed * tokenWeight`
- Exemple : `consumption = 7 * 20g = 140g`

**Formules de correction avec facteurs :**
- `tokensConsumedCorrected = ROUNDDOWN((consumption * correctionFactor) / tokenWeight, 0)`
- Exemple : `tokensConsumedCorrected = ROUNDDOWN((150g * 0.95) / 20g, 0) = ROUNDDOWN(142.5g / 20g, 0) = 7 tokens`

### E. Calculs de consommation par semaine (Référence Excel)

Ces calculs sont des estimations basées sur l'Excel. Le moteur doit calculer jour par jour selon la logique détaillée dans la section 3.

**Semaine 1 (Jours 1-7) :**
- Jours 1-3 : Néophobie (consommation = 0)
- Jours 4-7 : ~50% des rats consomment
- Formule Excel : `$G$13*$G$3*0.5` = 15g * 20 rats * 0.5 = 150g/jour
- Consommation brute : 150g * 4 jours = 600g
- Consommation totale corrigée : `ROUNDDOWN(600g * 0.95, 0)` = 570g → arrondi à 700g (pour tokens)

**Semaine 2 (Jours 8-14) :**
- Consommation normale : 150g/jour (15g * 20 rats * 0.5)
- Consommation brute : 150g * 7 jours = 1050g
- Consommation totale corrigée : `ROUNDDOWN(1050g * 0.93, 0)` = 976.5g → arrondi à 960g

**Semaine 3 (Jours 15-21) :**
- Consommation réduite : 45g/jour (15g * 20 rats * 0.15)
- Consommation brute : 45g * 7 jours = 315g
- Consommation totale corrigée : `ROUNDDOWN(315g * 1.0, 0)` = 315g → arrondi à 300g

## 3. Logique de Simulation (Boucle de jours variables)

Le script doit itérer de `day = 1` à `day = durationDays`.

- La simulation peut s'exécuter sur un nombre variable de jours (paramètre `durationDays`)
- Par défaut : 21 jours (3 semaines de 7 jours)
- La boucle itère de `day = 1` à `day = durationDays`

### Étape 1 : Gestion de la Population (Mortalité)

Pour chaque jour `d` de la simulation :

**Pour les Dominants :**
- Récupérer la dose cumulée au jour `d - deathDelay`
- Si `cumulatedDose[d - deathDelay] >= lethalDose` :
  - Calculer le nombre de morts : `deathsDominants = aliveDominants[d - deathDelay] - aliveDominants[d - deathDelay + 1]`
  - Mettre à jour : `aliveDominants[d] = aliveDominants[d - 1] - deathsDominants`

**Pour les Subordonnés :**
- Même logique que pour les dominants
- `aliveSubordinates[d] = aliveSubordinates[d - 1] - deathsSubordinates`

**Formule de calcul :**
```
Si day > deathDelay :
  Si cumulatedDose[day - deathDelay] >= lethalDose :
    deaths = alive[day - deathDelay] - alive[day - deathDelay + 1]
    alive[day] = alive[day - 1] - deaths
Sinon :
  alive[day] = alive[day - 1]
```

### Étape 2 : Calcul de la Demande (Appétit)

**Pour chaque groupe (Dominants et Subordonnés) :**

**Si jour <= neophobiaDays :**
- `Demande = 0` (néophobie active)

**Sinon, pour les Dominants :**
- Si `stopFeeding == true` ET `cumulatedDoseDominant >= lethalDose` :
  - `DemandeDominants = 0` (stop-feeding activé)
- Sinon :
  - `DemandeDominants = aliveDominants * dailyFoodNeed`
  - Exemple : `DemandeDominants = 6 * 15g = 90g`

**Pour les Subordonnés :**
- Si `stopFeeding == true` ET `cumulatedDoseSubordinate >= lethalDose` :
  - `DemandeSubordonnes = 0` (stop-feeding activé)
- Sinon :
  - `DemandeSubordonnes = aliveSubordinates * dailyFoodNeed`
  - Exemple : `DemandeSubordonnes = 14 * 15g = 210g`

**Formule complète :**
```
Si day <= neophobiaDays :
  DemandeDominants = 0
  DemandeSubordonnes = 0
Sinon :
  Si stopFeeding ET cumulatedDoseDominant >= lethalDose :
    DemandeDominants = 0
  Sinon :
    DemandeDominants = aliveDominants * dailyFoodNeed
  
  Si stopFeeding ET cumulatedDoseSubordinate >= lethalDose :
    DemandeSubordonnes = 0
  Sinon :
    DemandeSubordonnes = aliveSubordinates * dailyFoodNeed
```

### Étape 3 : Distribution de la Nourriture (Hiérarchie)

**Stock disponible au début du jour :**
- `StockDisponible = remainingStock[day - 1]` (ou `initialStock` si `day == 1`)

**Priorité 1 - Consommation des Dominants :**
- `ConsoDominants = min(StockDisponible, DemandeDominants)`
- Exemple : `ConsoDominants = min(300g, 90g) = 90g`
- Mise à jour : `StockRestant = StockDisponible - ConsoDominants`
- Exemple : `StockRestant = 300g - 90g = 210g`

**Priorité 2 - Consommation des Subordonnés :**
- `ConsoSubordonnes = min(StockRestant, DemandeSubordonnes)`
- Exemple : `ConsoSubordonnes = min(210g, 210g) = 210g`
- Mise à jour : `remainingStock[day] = StockRestant - ConsoSubordonnes`
- Exemple : `remainingStock[day] = 210g - 210g = 0g`

**Formule complète :**
```
StockDisponible = remainingStock[day - 1] (ou initialStock si day == 1)

// Priorité 1 : Dominants
ConsoDominants = min(StockDisponible, DemandeDominants)
StockRestant = StockDisponible - ConsoDominants

// Priorité 2 : Subordonnés
ConsoSubordonnes = min(StockRestant, DemandeSubordonnes)
remainingStock[day] = StockRestant - ConsoSubordonnes
```

### Étape 4 : Mise à jour des Cumuls

**Pour les Dominants :**
- Si `aliveDominants > 0` :
  - `DoseParRatDominant = ConsoDominants / aliveDominants`
  - `cumulatedDoseDominant[day] = cumulatedDoseDominant[day - 1] + DoseParRatDominant`
- Sinon :
  - `cumulatedDoseDominant[day] = cumulatedDoseDominant[day - 1]`
- Exemple : `DoseParRatDominant = 90g / 6 = 15g`, `cumulatedDoseDominant[day] = 30g + 15g = 45g`

**Pour les Subordonnés :**
- Si `aliveSubordinates > 0` :
  - `DoseParRatSubordonne = ConsoSubordonnes / aliveSubordinates`
  - `cumulatedDoseSubordinate[day] = cumulatedDoseSubordinate[day - 1] + DoseParRatSubordonne`
- Sinon :
  - `cumulatedDoseSubordinate[day] = cumulatedDoseSubordinate[day - 1]`
- Exemple : `DoseParRatSubordonne = 210g / 14 = 15g`, `cumulatedDoseSubordinate[day] = 0g + 15g = 15g`

**Formule complète :**
```
// Dominants
Si aliveDominants > 0 :
  DoseParRatDominant = ConsoDominants / aliveDominants
  cumulatedDoseDominant[day] = cumulatedDoseDominant[day - 1] + DoseParRatDominant
Sinon :
  cumulatedDoseDominant[day] = cumulatedDoseDominant[day - 1]

// Subordonnés
Si aliveSubordinates > 0 :
  DoseParRatSubordonne = ConsoSubordonnes / aliveSubordinates
  cumulatedDoseSubordinate[day] = cumulatedDoseSubordinate[day - 1] + DoseParRatSubordonne
Sinon :
  cumulatedDoseSubordinate[day] = cumulatedDoseSubordinate[day - 1]
```

## 4. Comportements attendus pour Cursor

Le script doit être capable de simuler ces deux scénarios critiques :

### Scénario "Sous-dosage" (AVK)

- Si `TotalInitialStock` est trop faible, les dominants vident les boîtes chaque jour
- Le cumul des subordonnés reste à 0
- À J+21, l'infestation n'est pas résolue (échec du joueur)

### Scénario "Stop-Feeding" (HRP)

- Les dominants s'arrêtent de consommer dès qu'ils ont atteint 15g (vers J+5)
- Le stock restant en boîte devient disponible pour les subordonnés plus tôt
- À J+14, 100% de la population a reçu une dose mortelle

## 5. Outputs attendus (Objet JSON)

Pour chaque jour, le calculateur doit renvoyer :

- `day`: Numéro du jour
- `remainingStock`: Stock total restant dans les boîtes
- `aliveDominants`: Nombre
- `aliveSubordinates`: Nombre
- `isEradicated`: Boolean
- `totalCost`: Coût total du traitement (voir calculs détaillés ci-dessous)

### Calculs de coûts détaillés

**Coût du produit :**
- Si prix par kg : `costProduct = (totalQuantityConsumed / 1000) * pricePerKg`
- Si prix par 20g (token) : `costProduct = (totalTokensConsumed) * pricePerToken`
- Exemple : `costProduct = (1500g / 1000) * 40€/kg = 1.5 * 40 = 60€`

**Coût des visites :**
- `costVisits = numVisits * costPerVisit`
- Exemple : `costVisits = 5 * 20€ = 100€`

**Coût total :**
- `totalCost = costProduct + costVisits`
- Exemple : `totalCost = 60€ + 100€ = 160€`

**Calcul du nombre de visites :**
- Visite initiale (setup) : 1 visite
- Visites de réapprovisionnement : selon les semaines
  - AVK : 5 visites totales (1 setup + 4 réapprovisionnements)
  - HRP : 4 visites totales (1 setup + 3 réapprovisionnements)
  - HRP avec monitoring : 4 visites (1 setup monitoring + 1 setup baiting + 2 réapprovisionnements)

## 6. Scénario Monitoring HRP

Ajouter les spécifications pour le scénario avec monitoring :

- Setup monitoring : 100g par station (50 tokens/sachets au total)
- Semaine 1 : Consommation du monitoring bait (non-toxique)
- Détection des stations consommées : seulement les stations avec consommation > 0
- Switch vers toxic bait : seulement les stations consommées reçoivent l'appât toxique
- Calcul des visites : 4 visites vs 5 pour AVK standard

## 7. Formules de correction et facteurs

Ajouter les facteurs de correction utilisés dans Excel :

- Facteur semaine 1 : 0.95 (réduction de 5% - ajustement pour néophobie)
- Facteur semaine 2 : 0.93 (réduction de 7% - ajustement pour mortalité progressive)
- Facteur semaine 3 : 1.0 (pas de réduction)

**Note :** Ces facteurs sont des approximations Excel. Le moteur doit calculer précisément jour par jour selon la logique détaillée dans la section 3.

## Conseil pour Cursor

"Écris une classe `RodentSimulator` en JavaScript. Utilise un tableau d'objets pour stocker l'état de chaque jour. Assure-toi que la consommation des subordonnés est bloquée si les dominants ont vidé le stock (`StockDisponible == 0`)."
