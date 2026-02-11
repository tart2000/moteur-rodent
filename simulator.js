/**
 * Classe RodentSimulator
 * Implémente la logique de simulation selon les spécifications de moteur.md
 */
class RodentSimulator {
    constructor(config, productType, userParams) {
        // Configuration de base
        this.durationDays = userParams.durationDays || config.simulation.durationDays;
        this.neophobiaDays = config.simulation.neophobiaDays;
        this.initialPopulation = userParams.initialPopulation || config.population.initialPopulation;
        this.dominanceRatio = userParams.dominanceRatio || config.population.dominanceRatio;
        this.ratWeight = userParams.ratWeight || config.population.ratWeight || 300;
        this.dailyFoodNeed = config.population.dailyFoodNeed;
        
        // Paramètres utilisateur
        this.numBoxes = userParams.numBoxes || config.defaultUserActions.numBoxes;
        this.sachetsPerBox = userParams.sachetsPerBox || config.defaultUserActions.sachetsPerBox;
        this.gramsPerSachet = userParams.gramsPerSachet || config.defaultUserActions.gramsPerSachet;
        
        // Calculs dérivés
        this.numBaitStations = this.numBoxes; // Alias pour la clarté : stations = boîtes
        this.quantityPerStation = this.sachetsPerBox * this.gramsPerSachet; // Calculé automatiquement
        this.initialStock = this.numBoxes * this.sachetsPerBox * this.gramsPerSachet;
        this.tokenWeight = this.gramsPerSachet; // tokens = sachets
        // tokensMax = nombre total de tokens/sachets au maximum (basé sur les inputs)
        // Exemple : 5 boîtes × 10 sachets = 50 tokens max
        this.tokensMax = this.numBoxes * this.sachetsPerBox;
        
        // Paramètres produit
        const product = config.products[productType];
        this.lethalDose = product.lethalDose;
        this.deathDelay = product.deathDelay;
        this.stopFeeding = product.stopFeeding;
        this.productType = productType;
        
        // Calculs initiaux
        this.numDominants = Math.round(this.initialPopulation * this.dominanceRatio);
        this.numSubordinates = this.initialPopulation - this.numDominants;
        
        // État de la simulation
        this.results = [];
        this.currentDay = 0;
        
        // Prix (depuis config ou userParams, avec valeurs par défaut)
        const pricing = config.pricing || { pricePerKg: 0.6, pricePerToken: 0.12, costPerVisit: 40 };
        const productsPricing = pricing.products || {};
        
        // Déterminer le prix par défaut selon le produit
        let defaultPricePerToken = pricing.pricePerToken || 0.12;
        if (productType === 'AVK' && productsPricing.AVK) {
            defaultPricePerToken = productsPricing.AVK.standard?.pricePerToken || productsPricing.AVK.pricePerToken || defaultPricePerToken;
        } else if (productType === 'HRP' && productsPricing.HRP) {
            defaultPricePerToken = productsPricing.HRP.pricePerToken || defaultPricePerToken;
        }
        
        this.pricePerKg = userParams.pricePerKg || pricing.pricePerKg;
        this.pricePerToken = userParams.pricePerToken || defaultPricePerToken;
        this.costPerVisit = userParams.costPerVisit || pricing.costPerVisit || 40;
        this.numVisits = productType === 'AVK' ? 5 : 4;
    }
    
    /**
     * Lance la simulation complète
     */
    simulate() {
        this.results = [];
        
        // État initial
        let aliveDominants = this.numDominants;
        let aliveSubordinates = this.numSubordinates;
        let remainingStock = this.initialStock;
        let remainingTokens = this.tokensMax;
        let cumulatedDoseDominant = 0;
        let cumulatedDoseSubordinate = 0;
        let totalConsumedDominants = 0; // Consommation totale cumulée des dominants
        let totalConsumedSubordinates = 0; // Consommation totale cumulée des subordonnés
        let totalConsumed = 0;
        let totalCost = 0;
        
        // Historique pour calculer les morts
        const history = [];
        let dominantsHaveStartedDying = false;
        
        for (let day = 1; day <= this.durationDays; day++) {
            const dayResult = this.calculateDay(
                day,
                aliveDominants,
                aliveSubordinates,
                remainingStock,
                remainingTokens,
                cumulatedDoseDominant,
                cumulatedDoseSubordinate,
                totalConsumedDominants,
                totalConsumedSubordinates,
                totalConsumed,
                totalCost,
                history,
                dominantsHaveStartedDying
            );
            
            // Mise à jour des variables d'état
            dominantsHaveStartedDying = dominantsHaveStartedDying || (aliveDominants > dayResult.aliveDominants);
            aliveDominants = dayResult.aliveDominants;
            aliveSubordinates = dayResult.aliveSubordinates;
            remainingStock = dayResult.remainingStock;
            remainingTokens = dayResult.remainingTokens;
            cumulatedDoseDominant = dayResult.cumulatedDoseDominant;
            cumulatedDoseSubordinate = dayResult.cumulatedDoseSubordinate;
            totalConsumedDominants = dayResult.totalConsumedDominants;
            totalConsumedSubordinates = dayResult.totalConsumedSubordinates;
            totalConsumed += dayResult.consumption;
            totalCost = dayResult.totalCost;
            
            // Ajouter à l'historique avec la consommation totale
            history.push({
                day,
                aliveDominants,
                aliveSubordinates,
                cumulatedDoseDominant,
                cumulatedDoseSubordinate,
                totalConsumedDominants,
                totalConsumedSubordinates
            });
            
            this.results.push(dayResult);
        }
        
        return this.results;
    }
    
    /**
     * Calcule l'état pour un jour donné
     */
    calculateDay(day, aliveDominants, aliveSubordinates, remainingStock, remainingTokens, 
                  cumulatedDoseDominant, cumulatedDoseSubordinate, totalConsumedDominants, totalConsumedSubordinates, totalConsumed, totalCost, history, dominantsHaveStartedDying) {
        
        // ÉTAPE 1 : Gestion de la Population (Mortalité) – fenêtre de 3 jours [deathDelay, deathDelay+2], répartition linéaire
        let newAliveDominants = aliveDominants;
        let newAliveSubordinates = aliveSubordinates;
        
        let totalDeathsDominants = 0;
        let totalDeathsSubordinates = 0;
        
        if (day > this.deathDelay) {
            const delay = this.deathDelay;
            // Les cohortes qui contribuent aujourd'hui : exposureDay = day - delay - offset, offset ∈ {0, 1, 2}
            for (let offset = 0; offset <= 2; offset++) {
                const exposureDay = day - delay - offset;
                if (exposureDay < 1) continue;
                const historyEntry = history.find(h => h.day === exposureDay);
                if (!historyEntry) continue;
                
                // Répartition linéaire (1 : 2 : 3) pour cette cohorte : d0, d1, d2 entiers, somme = N
                const slotDeaths = (N) => {
                    const d0 = Math.floor(N / 6);
                    const d1 = Math.floor(2 * N / 6);
                    const d2 = N - d0 - d1;
                    return [d0, d1, d2][offset];
                };
                
                // Dominants
                if (historyEntry.cumulatedDoseDominant >= this.lethalDose && historyEntry.totalConsumedDominants > 0) {
                    const possibleDeaths = Math.floor(historyEntry.totalConsumedDominants / this.lethalDose);
                    const N = Math.min(possibleDeaths, historyEntry.aliveDominants);
                    totalDeathsDominants += slotDeaths(N);
                }
                
                // Subordonnés
                if (historyEntry.cumulatedDoseSubordinate >= this.lethalDose && historyEntry.totalConsumedSubordinates > 0) {
                    const possibleDeaths = Math.floor(historyEntry.totalConsumedSubordinates / this.lethalDose);
                    const N = Math.min(possibleDeaths, historyEntry.aliveSubordinates);
                    totalDeathsSubordinates += slotDeaths(N);
                }
            }
            
            totalDeathsDominants = Math.min(totalDeathsDominants, aliveDominants);
            totalDeathsSubordinates = Math.min(totalDeathsSubordinates, aliveSubordinates);
            newAliveDominants = Math.max(0, aliveDominants - totalDeathsDominants);
            newAliveSubordinates = Math.max(0, aliveSubordinates - totalDeathsSubordinates);
        }
        
        // ÉTAPE 2 : Calcul de la Demande (Appétit)
        let demandDominants = 0;
        let demandSubordinates = 0;
        
        if (day <= this.neophobiaDays) {
            // Néophobie : pas de consommation
            demandDominants = 0;
            demandSubordinates = 0;
        } else {
            // Dominants
            if (this.stopFeeding && cumulatedDoseDominant >= this.lethalDose) {
                demandDominants = 0;
            } else {
                demandDominants = newAliveDominants * this.dailyFoodNeed;
            }
            
            // Subordonnés : pas d'accès à l'appât tant qu'aucun dominant n'est mort
            if (!dominantsHaveStartedDying) {
                demandSubordinates = 0;
            } else if (this.stopFeeding && cumulatedDoseSubordinate >= this.lethalDose) {
                demandSubordinates = 0;
            } else {
                demandSubordinates = newAliveSubordinates * this.dailyFoodNeed;
            }
        }
        
        // Ajout de stock tous les 7 jours (AVANT consommation du jour)
        // On raisonne en grammes et on dérive ensuite les tokens pour les coûts
        let tokensAdded = 0;
        let currentRemainingStock = remainingStock;
        
        if (day % 7 === 0 && day > 0) {
            // Stock cible en grammes (plein) : tokensMax * poids d'un sachet
            const targetStock = this.tokensMax * this.tokenWeight;
            const stockToAdd = Math.max(0, targetStock - remainingStock);
            
            if (stockToAdd > 0) {
                // Nombre de sachets ajoutés (arrondi au dessus pour ne jamais sous‑estimer)
                tokensAdded = Math.ceil(stockToAdd / this.tokenWeight);
                const stockAdded = tokensAdded * this.tokenWeight;
                currentRemainingStock = remainingStock + stockAdded;
            }
        }
        
        // ÉTAPE 3 : Distribution de la Nourriture (Hiérarchie)
        const stockDisponible = currentRemainingStock;
        
        // Priorité 1 : Dominants
        const consoDominants = Math.min(stockDisponible, demandDominants);
        const stockRestant = stockDisponible - consoDominants;
        
        // Priorité 2 : Subordonnés
        const consoSubordonnes = Math.min(stockRestant, demandSubordinates);
        const newRemainingStock = stockRestant - consoSubordonnes;
        
        const totalConsumption = consoDominants + consoSubordonnes;
        
        // ÉTAPE 4 : Mise à jour des Cumuls
        let newCumulatedDoseDominant = cumulatedDoseDominant;
        let newCumulatedDoseSubordinate = cumulatedDoseSubordinate;
        let newTotalConsumedDominants = totalConsumedDominants;
        let newTotalConsumedSubordinates = totalConsumedSubordinates;
        
        if (newAliveDominants > 0) {
            const doseParRatDominant = consoDominants / newAliveDominants;
            newCumulatedDoseDominant = cumulatedDoseDominant + doseParRatDominant;
            // Ajouter la consommation des dominants à la consommation totale cumulée
            newTotalConsumedDominants = totalConsumedDominants + consoDominants;
        }
        
        if (newAliveSubordinates > 0) {
            const doseParRatSubordonne = consoSubordonnes / newAliveSubordinates;
            newCumulatedDoseSubordinate = cumulatedDoseSubordinate + doseParRatSubordonne;
            // Ajouter la consommation des subordonnés à la consommation totale cumulée
            newTotalConsumedSubordinates = totalConsumedSubordinates + consoSubordonnes;
        }
        
        // Calcul des tokens restants d'après le stock en grammes
        const newRemainingTokens = Math.floor(newRemainingStock / this.tokenWeight);
        
        // Tokens disponibles pour le graphique : stock en grammes AU DÉBUT du jour
        // (après réappro éventuel, avant consommation), converti en équivalent sachets
        const availableTokens = Math.floor(currentRemainingStock / this.tokenWeight);
        
        // Calcul du coût cumulé
        // Le coût est basé uniquement sur les tokens ajoutés et les visites
        let dailyCostProduct = 0;
        if (tokensAdded > 0) {
            // Coût des tokens ajoutés (prix par token)
            dailyCostProduct = tokensAdded * this.pricePerToken;
        }
        
        // Coût des visites (aux jours de visite : 1, 7, 14, 21, etc.)
        const visitDays = [];
        for (let d = 1; d <= this.durationDays; d += 7) {
            visitDays.push(d);
        }
        const dailyCostVisits = visitDays.includes(day) ? this.costPerVisit : 0;
        const newTotalCost = totalCost + dailyCostProduct + dailyCostVisits;
        
        // Vérifier si éradiqué
        const isEradicated = newAliveDominants === 0 && newAliveSubordinates === 0;
        
        return {
            day,
            aliveDominants: newAliveDominants,
            aliveSubordinates: newAliveSubordinates,
            totalAlive: newAliveDominants + newAliveSubordinates,
            remainingStock: newRemainingStock,
            remainingTokens: newRemainingTokens,
            availableTokens: availableTokens, // Tokens disponibles au début du jour (pour le graphique)
            tokensAdded,
            consumption: totalConsumption,
            cumulatedDoseDominant: newCumulatedDoseDominant,
            cumulatedDoseSubordinate: newCumulatedDoseSubordinate,
            totalConsumedDominants: newTotalConsumedDominants,
            totalConsumedSubordinates: newTotalConsumedSubordinates,
            totalCost: newTotalCost,
            isEradicated
        };
    }
    
    /**
     * Retourne les résultats de la simulation
     */
    getResults() {
        return this.results;
    }
}
