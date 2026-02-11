/**
 * Application principale - Gestion de l'interface
 */

let chart = null;
let configData = null;

// Charger la configuration au démarrage
async function loadConfig() {
    try {
        const response = await fetch('config.json');
        configData = await response.json();
        initializeForm();
    } catch (error) {
        console.error('Erreur lors du chargement de config.json:', error);
        // Utiliser des valeurs par défaut si le fichier n'est pas accessible
        configData = {
            simulation: { durationDays: 21, neophobiaDays: 3 },
            population: { initialPopulation: 20, dominanceRatio: 0.3, ratWeight: 300, foodCompetition: 0.5, dailyFoodNeed: 15 },
            products: {
                AVK: { name: "Anticoagulant", lethalDose: 60, deathDelay: 7, stopFeeding: false },
                HRP: { name: "Harmonix", lethalDose: 15, deathDelay: 3, stopFeeding: true }
            },
            defaultUserActions: { numBoxes: 5, sachetsPerBox: 4, gramsPerSachet: 20 },
            pricing: { 
                pricePerKg: 0.6, 
                pricePerToken: 0.12, 
                costPerVisit: 40,
                products: {
                    AVK: { standard: { pricePerToken: 0.12, pricePerKg: 0.6 } },
                    HRP: { pricePerToken: 0.31, pricePerKg: 1.55 }
                }
            }
        };
        initializeForm();
    }
}

// Mettre à jour le prix selon le produit sélectionné
function updatePriceForProduct() {
    const productType = document.getElementById('productType').value;
    const pricing = configData.pricing || {};
    const productsPricing = pricing.products || {};
    
    let pricePerToken = pricing.pricePerToken || 0.12;
    
    // Récupérer le prix selon le produit
    if (productType === 'AVK' && productsPricing.AVK) {
        // Utiliser le prix standard par défaut pour AVK
        pricePerToken = productsPricing.AVK.standard?.pricePerToken || productsPricing.AVK.pricePerToken || pricePerToken;
    } else if (productType === 'HRP' && productsPricing.HRP) {
        pricePerToken = productsPricing.HRP.pricePerToken || pricePerToken;
    }
    
    document.getElementById('pricePerToken').value = pricePerToken;
}

// Initialiser le formulaire avec les valeurs par défaut
function initializeForm() {
    document.getElementById('durationDays').value = configData.simulation.durationDays;
    document.getElementById('initialPopulation').value = configData.population.initialPopulation;
    document.getElementById('ratWeight').value = configData.population.ratWeight || 300;
    document.getElementById('dominanceRatio').value = configData.population.dominanceRatio;
    document.getElementById('numBoxes').value = configData.defaultUserActions.numBoxes;
    document.getElementById('sachetsPerBox').value = configData.defaultUserActions.sachetsPerBox;
    document.getElementById('gramsPerSachet').value = configData.defaultUserActions.gramsPerSachet;
    
    // Vérifier que pricing existe, sinon utiliser des valeurs par défaut
    const pricing = configData.pricing || { pricePerToken: 0.12, costPerVisit: 40 };
    document.getElementById('costPerVisit').value = pricing.costPerVisit || 40;
    
    // Mettre à jour le prix selon le produit sélectionné
    updatePriceForProduct();
}

// Lancer la simulation
function runSimulation() {
    // Récupérer les paramètres du formulaire
    const userParams = {
        durationDays: parseInt(document.getElementById('durationDays').value),
        initialPopulation: parseInt(document.getElementById('initialPopulation').value),
        ratWeight: parseInt(document.getElementById('ratWeight').value),
        dominanceRatio: parseFloat(document.getElementById('dominanceRatio').value),
        numBoxes: parseInt(document.getElementById('numBoxes').value),
        sachetsPerBox: parseInt(document.getElementById('sachetsPerBox').value),
        gramsPerSachet: parseInt(document.getElementById('gramsPerSachet').value),
        pricePerToken: parseFloat(document.getElementById('pricePerToken').value),
        costPerVisit: parseFloat(document.getElementById('costPerVisit').value)
    };
    
    const productType = document.getElementById('productType').value;
    
    // Créer et lancer la simulation
    const simulator = new RodentSimulator(configData, productType, userParams);
    const results = simulator.simulate();
    
    // Afficher les résultats
    updateChart(results);
    updateTable(results);
}

// Mettre à jour le graphique
function updateChart(results) {
    const ctx = document.getElementById('chartCanvas').getContext('2d');
    
    // Détruire le graphique existant s'il existe
    if (chart) {
        chart.destroy();
    }
    
    const days = results.map(r => r.day);
    const totalRats = results.map(r => r.totalAlive);
    const tokens = results.map(r => r.availableTokens); // Tokens disponibles au début du jour (après ajout, avant consommation)
    const costs = results.map(r => r.totalCost);
    
    chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: days,
            datasets: [
                {
                    label: 'Rats vivants',
                    data: totalRats,
                    borderColor: 'rgb(239, 68, 68)',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    tension: 0.1
                },
                {
                    label: 'Tokens disponibles',
                    data: tokens,
                    borderColor: 'rgb(59, 130, 246)',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    tension: 0.1
                },
                {
                    label: 'Prix cumulé (€)',
                    data: costs,
                    borderColor: 'rgb(34, 197, 94)',
                    backgroundColor: 'rgba(34, 197, 94, 0.1)',
                    tension: 0.1,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Rats / Tokens'
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: 'Prix (€)'
                    },
                    grid: {
                        drawOnChartArea: false
                    }
                }
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top'
                }
            }
        }
    });
}

// Mettre à jour le tableau
function updateTable(results) {
    const tbody = document.querySelector('#resultsTable tbody');
    tbody.innerHTML = '';
    
    results.forEach(result => {
        const row = document.createElement('tr');
        
        // Couleur de fond selon l'éradication
        if (result.isEradicated) {
            row.classList.add('bg-green-50');
        }
        
        row.innerHTML = `
            <td class="px-4 py-2 text-center">${result.day}</td>
            <td class="px-4 py-2 text-center">${Math.round(result.aliveDominants)}</td>
            <td class="px-4 py-2 text-center">${Math.round(result.aliveSubordinates)}</td>
            <td class="px-4 py-2 text-center font-semibold">${result.totalAlive}</td>
            <td class="px-4 py-2 text-center">${result.availableTokens}</td>
            <td class="px-4 py-2 text-center ${result.tokensAdded > 0 ? 'font-bold text-blue-600' : ''}">${result.tokensAdded > 0 ? `+${result.tokensAdded}` : '-'}</td>
            <td class="px-4 py-2 text-center">${result.consumption.toFixed(1)}</td>
            <td class="px-4 py-2 text-center">${result.cumulatedDoseDominant.toFixed(2)}</td>
            <td class="px-4 py-2 text-center">${result.cumulatedDoseSubordinate.toFixed(2)}</td>
            <td class="px-4 py-2 text-center">${result.totalCost.toFixed(2)}</td>
            <td class="px-4 py-2 text-center">${result.isEradicated ? '✓' : ''}</td>
        `;
        
        tbody.appendChild(row);
    });
}

// Initialisation au chargement de la page
document.addEventListener('DOMContentLoaded', () => {
    loadConfig();
    
    // Écouter le bouton de simulation
    document.getElementById('runSimulation').addEventListener('click', runSimulation);
    
    // Écouter le changement de produit pour mettre à jour le prix
    document.getElementById('productType').addEventListener('change', () => {
        updatePriceForProduct();
    });
});
