import { CurrentWeather, LocationPoint, ClimateAnomaly, AiDiagnostic } from '../types/weather';
import { buildStructuredDiagnosticLocally } from './localWeatherQa';

export async function generateClimateDiagnostic(
  station: LocationPoint,
  weather: CurrentWeather,
  anomaly: ClimateAnomaly
): Promise<AiDiagnostic> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch('/api/diagnose', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ station, weather, anomaly })
    });

    if (res.ok) {
      const data = await res.json();
      if (data && data.success && data.diagnostic) {
        return {
          summary: data.diagnostic.summary || "Diagnostic météorologique établi avec succès.",
          healthAdvice: Array.isArray(data.diagnostic.healthAdvice) ? data.diagnostic.healthAdvice : ["Restez bien hydraté tout au long de la journée."],
          agricultureImpact: data.diagnostic.agricultureImpact || "Conditions stables pour la végétation locale.",
          energyImpact: data.diagnostic.energyImpact || "Consommation énergétique modérée.",
          extremeRiskLevel: data.diagnostic.extremeRiskLevel || (anomaly.severity === 'CRITICAL' ? 'ÉLEVÉ' : 'FAIBLE'),
          vigilanceMessage: data.diagnostic.vigilanceMessage || "Aucune vigilance particulière requise à cette heure.",
          generatedAt: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
        };
      }
    }
  } catch (err) {
    console.warn('Utilisation du moteur de diagnostic local optimisé:', err);
  } finally {
    window.clearTimeout(timeoutId);
  }

  return generateLocalIntelligentDiagnostic(station, weather, anomaly);
}

export function generateLocalIntelligentDiagnostic(
  station: LocationPoint,
  weather: CurrentWeather,
  anomaly: ClimateAnomaly
): AiDiagnostic {
  return buildStructuredDiagnosticLocally(station, weather, anomaly);
}
