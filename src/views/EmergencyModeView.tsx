import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Flame,
  MapPin,
  PhoneCall,
  ShieldAlert,
  Snowflake,
  Sun,
  Waves,
  WifiOff,
} from 'lucide-react';
import { LocationPoint } from '../types/weather';
import { DataProvenanceBadge } from '../components/DataProvenanceBadge';

interface EmergencyModeViewProps {
  station: LocationPoint;
  isLightMode?: boolean;
  onBackToRealtime?: () => void;
}

interface EmergencyNumberCard {
  number: string;
  title: string;
  scope: string;
  whenToCall: string;
}

const EMERGENCY_NUMBERS: EmergencyNumberCard[] = [
  {
    number: '112',
    title: 'Urgence Européenne',
    scope: 'Union Européenne (fonctionne sans carte SIM)',
    whenToCall: 'Toute urgence vitale, accident grave ou détresse immédiate.',
  },
  {
    number: '18',
    title: 'Sapeurs-Pompiers',
    scope: 'France',
    whenToCall: 'Incendie, inondation, effondrement, accident de la route, secours à personne.',
  },
  {
    number: '15',
    title: 'SAMU (Urgences Médicales)',
    scope: 'France',
    whenToCall: 'Malaise grave, hypothermie, coup de chaleur, traumatisme sévère.',
  },
  {
    number: '17',
    title: 'Police / Gendarmerie',
    scope: 'France',
    whenToCall: 'Trouble à l’ordre public, évacuation forcée, secteur routier coupé.',
  },
  {
    number: '114',
    title: 'Urgence SMS / Sourds & Malentendants',
    scope: 'France (SMS ou app)',
    whenToCall: 'Joindre les secours par écrit si la parole est impossible.',
  },
  {
    number: '196',
    title: 'Secours en Mer (CROSS)',
    scope: 'Littoral & Mer France',
    whenToCall: 'Submersion côtière, baigneur ou embarcation en détresse.',
  },
  {
    number: '115',
    title: 'Samu Social (Hébergement Urgence)',
    scope: 'France (Grand Froid / Canicule)',
    whenToCall: 'Signaler une personne sans abri exposée au gel ou à la canicule.',
  },
];

const PROTOCOL_CARDS = [
  {
    id: 'flood',
    title: 'Inondation & Crue Rapide',
    Icon: Waves,
    rules: [
      'Ne jamais s’engager à pied ou en voiture sur une route ou un passage souterrain inondé (30 cm d’eau suffisent à emporter un véhicule).',
      'Couper le disjoncteur électrique et l’arrivée de gaz si le niveau monte vers le tableau.',
      'Rejoindre les étages supérieurs ou un point haut ; ne jamais descendre chercher des biens en cave ou parking souterrain.',
      'Préparer un kit autonome : eau potable, papiers d’identité, lampe, médicaments et chargeur.',
    ],
  },
  {
    id: 'earthquake',
    title: 'Séisme & Répliques / Tsunami',
    Icon: Activity,
    rules: [
      'À l’intérieur : se baisser, s’abriter sous une table solide ou contre un mur porteur, et protéger tête et nuque.',
      'Ne pas utiliser les ascenseurs ; s’éloigner des fenêtres, miroirs et luminaires.',
      'À l’extérieur : rester à distance des façades, ponts et câbles électriques tombés.',
      'Sur le littoral après une forte secousse ou un retrait brutal de la mer : gagner immédiatement les hauteurs (> 30 m d’altitude).',
    ],
  },
  {
    id: 'fire',
    title: 'Incendie de Forêt & Fumées',
    Icon: Flame,
    rules: [
      'Ne pas fuir à pied ni s’engager en voiture dans un panache de fumée dense sans visibilité.',
      'Une maison aux volets fermés offre généralement une meilleure protection qu’un véhicule surpris par le front de flammes.',
      'Arroser le pourtour immédiat si possible avant le passage du feu, calfeutrer les portes avec des linges humides et fermer la VMC.',
      'Rester joignable et signaler toute personne isolée ou immobile au 18 / 112.',
    ],
  },
  {
    id: 'cold',
    title: 'Grand Froid, Verglas & Coupure Électrique',
    Icon: Snowflake,
    rules: [
      'Ne jamais utiliser un chauffage d’appoint à combustion en continu ou un groupe électrogène en intérieur (risque mortel de monoxyde de carbone).',
      'Limiter les déplacements routiers en cas de pluie verglaçante ; prévoir couverture, eau et batterie dans le véhicule.',
      'Protéger les extrémités (mains, pieds, visage) et signaler toute personne sans abri au 115.',
    ],
  },
  {
    id: 'heat',
    title: 'Canicule Extrême',
    Icon: Sun,
    rules: [
      'Boire régulièrement sans attendre la soif et humidifier le corps plusieurs fois par jour.',
      'Fermer volets et fenêtres exposés le jour ; ouvrir la nuit uniquement lorsque l’air extérieur redescend sous la température intérieure.',
      'Prendre des nouvelles des personnes âgées ou isolées (registre communal plan canicule).',
    ],
  },
];

export const EmergencyModeView: React.FC<EmergencyModeViewProps> = ({
  station,
  isLightMode = false,
  onBackToRealtime,
}) => {
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const surface = isLightMode
    ? 'bg-white border-slate-300 text-slate-950'
    : 'bg-slate-950 border-slate-800 text-slate-50';
  const box = isLightMode
    ? 'bg-slate-50 border-slate-300 text-slate-900'
    : 'bg-slate-900 border-slate-800 text-slate-100';
  const muted = isLightMode ? 'text-slate-600' : 'text-slate-400';

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-10">
      <div className={`rounded-2xl border p-5 sm:p-6 ${surface}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <DataProvenanceBadge
                provenance="Officiel"
                source="Sécurité Civile / Gouvernement.fr (consignes nationales)"
                isLightMode={isLightMode}
              />
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-mono font-bold ${
                  isOffline
                    ? 'bg-amber-950 text-amber-200 border-amber-500/50'
                    : isLightMode
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40'
                }`}
              >
                <WifiOff className="w-3 h-3" />
                <span>{isOffline ? 'HORS-LIGNE — PAGE DISPONIBLE EN CACHE' : 'DISPONIBLE HORS-LIGNE VIA CACHE LOCAL'}</span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight flex items-center gap-2.5">
              <ShieldAlert className="w-7 h-7 text-rose-500 shrink-0" />
              <span>Mode Urgence &amp; Numéros de Secours</span>
            </h1>

            <p className={`text-xs sm:text-sm flex flex-wrap items-center gap-2 ${muted}`}>
              <MapPin className="w-4 h-4 text-emerald-500" />
              <span>
                Position de référence enregistrée : <strong>{station.name}</strong> ({station.department}) —{' '}
                <span className="font-mono tabular-nums">
                  {station.latitude.toFixed(4)}°, {station.longitude.toFixed(4)}°
                </span>
              </span>
            </p>
          </div>

          {onBackToRealtime && (
            <button
              type="button"
              onClick={onBackToRealtime}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition ${box}`}
            >
              Retour Temps Réel
            </button>
          )}
        </div>
      </div>

      {/* Numéros d'urgence */}
      <div className={`rounded-2xl border p-5 ${surface}`}>
        <div className="flex items-center justify-between gap-2 mb-4">
          <h2 className="text-base font-black uppercase tracking-wide flex items-center gap-2">
            <PhoneCall className="w-4 h-4 text-rose-500" />
            <span>Numéros d’Appels d’Urgence Gratuits (24h/24)</span>
          </h2>
          <DataProvenanceBadge provenance="Officiel" compact isLightMode={isLightMode} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {EMERGENCY_NUMBERS.map((item) => (
            <a
              key={item.number}
              href={`tel:${item.number}`}
              className={`rounded-xl border p-4 transition hover:border-rose-500 block ${box}`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-3xl font-black font-mono tabular-nums text-rose-500">
                  {item.number}
                </span>
                <span className={`text-[11px] font-semibold ${muted}`}>{item.scope}</span>
              </div>
              <div className="font-bold text-sm mt-1">{item.title}</div>
              <p className={`text-xs mt-1 leading-relaxed ${muted}`}>{item.whenToCall}</p>
            </a>
          ))}
        </div>
      </div>

      {/* Consignes de survie et réflexes immédiats */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PROTOCOL_CARDS.map((card) => {
          const Icon = card.Icon;
          return (
            <div key={card.id} className={`rounded-2xl border p-5 space-y-3 ${surface}`}>
              <div className="flex items-center gap-2.5 border-b border-slate-800/30 pb-3">
                <Icon className="w-5 h-5 text-amber-500 shrink-0" />
                <h3 className="font-black text-base">{card.title}</h3>
              </div>
              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed">
                {card.rules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-1" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
};
