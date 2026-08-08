export type AdviceTone = 'priority' | 'attention' | 'success' | 'info';

export interface VideoAdviceInput {
  platform: string;
  format?: string | null;
  durationSeconds?: number | null;
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  avgWatchSeconds?: number | null;
  avgWatchRatio?: number | null;
  engagementRate?: number | null;
  benchmark?: {
    p25: number;
    p75: number;
    sampleSize: number;
  } | null;
}

export interface VideoAdviceItem {
  category: 'retention' | 'engagement' | 'distribution';
  tone: AdviceTone;
  title: string;
  diagnosis: string;
  action: string;
}

export interface PlatformVideoAdvice {
  platform: string;
  format: string | null;
  views: number;
  retentionRate: number | null;
  engagementRate: number | null;
  shareRate: number | null;
  sampleLimited: boolean;
  items: VideoAdviceItem[];
}

interface RetentionThresholds {
  weak: number;
  good: number;
  hookSeconds: number;
}

export function buildPlatformVideoAdvice(input: VideoAdviceInput): PlatformVideoAdvice {
  const platform = normalizedLabel(input.platform, 'INCONNU');
  const format = input.format ? normalizedLabel(input.format, '') : null;
  const duration = positiveNumber(input.durationSeconds);
  const views = nonNegativeNumber(input.views) ?? 0;
  const likes = nonNegativeNumber(input.likes);
  const comments = nonNegativeNumber(input.comments);
  const shares = nonNegativeNumber(input.shares);
  const avgWatchSeconds = positiveNumber(input.avgWatchSeconds);
  const explicitRetention = ratio(input.avgWatchRatio);
  const retentionRate = explicitRetention ?? deriveRetention(avgWatchSeconds, duration);
  const engagementRate = ratio(input.engagementRate)
    ?? deriveEngagement(views, likes, comments, shares);
  const shareRate = views > 0 && shares != null ? shares / views : null;
  const sampleLimited = views < 100;
  const thresholds = retentionThresholds(duration, format);

  const items = [
    retentionAdvice(retentionRate, avgWatchSeconds, thresholds),
    engagementAdvice(platform, engagementRate, shareRate, retentionRate, thresholds, avgWatchSeconds),
    distributionAdvice(input.benchmark, views, retentionRate, engagementRate, thresholds, platform),
  ];

  return {
    platform,
    format,
    views,
    retentionRate,
    engagementRate,
    shareRate,
    sampleLimited,
    items,
  };
}

function retentionAdvice(
  retention: number | null,
  avgWatchSeconds: number | null,
  thresholds: RetentionThresholds,
): VideoAdviceItem {
  if (retention == null) {
    return {
      category: 'retention',
      tone: 'info',
      title: 'Rétention indisponible',
      diagnosis: 'La plateforme ne fournit pas encore assez de temps de visionnage pour juger le montage.',
      action: 'Attendre les prochaines métriques ou vérifier la courbe de rétention dans la plateforme.',
    };
  }

  if (retention < thresholds.weak) {
    return {
      category: 'retention',
      tone: 'priority',
      title: 'Début à vérifier',
      diagnosis: `Rétention moyenne faible (${percent(retention)}${watchSuffix(avgWatchSeconds)}). Elle ne localise pas la chute, mais le hook est le premier point à contrôler.`,
      action: `Montrer la promesse ou le meilleur plan dans les ${thresholds.hookSeconds} premières secondes et supprimer toute intro lente.`,
    };
  }

  if (retention < thresholds.good) {
    return {
      category: 'retention',
      tone: 'attention',
      title: 'Rythme à resserrer',
      diagnosis: `Rétention moyenne (${percent(retention)}${watchSuffix(avgWatchSeconds)}) : le sujet intéresse, mais une partie du public décroche.`,
      action: `Raccourcir les transitions et placer une nouvelle information forte avant ${watchPosition(avgWatchSeconds)}.`,
    };
  }

  return {
    category: 'retention',
    tone: 'success',
    title: 'Rétention solide',
    diagnosis: `La vidéo conserve bien son audience (${percent(retention)}${watchSuffix(avgWatchSeconds)}).`,
    action: `Conserver ce rythme et placer le CTA principal juste avant ${watchPosition(avgWatchSeconds)}.`,
  };
}

function engagementAdvice(
  platform: string,
  engagement: number | null,
  shareRate: number | null,
  retention: number | null,
  thresholds: RetentionThresholds,
  avgWatchSeconds: number | null,
): VideoAdviceItem {
  if (engagement == null) {
    return {
      category: 'engagement',
      tone: 'info',
      title: 'Engagement indisponible',
      diagnosis: 'Aucune interaction exploitable ne permet encore de juger les réactions du public.',
      action: 'Contrôler de nouveau après la prochaine collecte de likes, commentaires et partages.',
    };
  }

  const strongRetention = retention != null && retention >= thresholds.good;
  if (engagement < 0.008) {
    return {
      category: 'engagement',
      tone: 'priority',
      title: strongRetention ? 'Fin / CTA à renforcer' : 'Interaction à déclencher plus tôt',
      diagnosis: strongRetention
        ? `Bonne rétention, mais engagement faible (${percent(engagement)}) : le contenu est regardé sans provoquer d’action.`
        : `Engagement faible (${percent(engagement)}) : peu de spectateurs réagissent ou commentent.`,
      action: strongRetention
        ? `Poser une seule question concrète et afficher le CTA avant ${watchPosition(avgWatchSeconds)}.`
        : 'Poser une question simple dès le premier tiers et répondre rapidement aux premiers commentaires.',
    };
  }

  if (engagement < 0.02) {
    const lowShares = shareRate != null && shareRate < 0.0015;
    return {
      category: 'engagement',
      tone: 'attention',
      title: lowShares ? 'Engagement correct, peu de partages' : 'Engagement correct',
      diagnosis: `Les interactions représentent ${percent(engagement)} des vues${shareRate == null ? '' : `, dont ${percent(shareRate)} de partages`}.`,
      action: lowShares
        ? sharingAction(platform)
        : 'Relancer la conversation avec une question épinglée et répondre aux commentaires utiles.',
    };
  }

  const strongShares = shareRate != null && shareRate >= 0.005;
  return {
    category: 'engagement',
    tone: 'success',
    title: strongShares ? 'Très bon potentiel de partage' : 'Bon engagement',
    diagnosis: `Les interactions sont fortes (${percent(engagement)}${shareRate == null ? '' : `, partages ${percent(shareRate)}`}).`,
    action: strongShares
      ? 'Amplifier maintenant la diffusion et réutiliser le même angle dans une prochaine vidéo.'
      : 'Réutiliser le sujet et la structure, puis inviter explicitement au partage.',
  };
}

function distributionAdvice(
  benchmark: VideoAdviceInput['benchmark'],
  views: number,
  retention: number | null,
  engagement: number | null,
  thresholds: RetentionThresholds,
  platform: string,
): VideoAdviceItem {
  if (!benchmark || benchmark.sampleSize < 8 || benchmark.p75 <= benchmark.p25) {
    return {
      category: 'distribution',
      tone: 'info',
      title: 'Comparaison en attente',
      diagnosis: 'Pas encore assez de vidéos comparables au même âge pour juger la diffusion.',
      action: 'Décider d’abord avec la rétention et l’engagement, puis revoir la comparaison plus tard.',
    };
  }

  if (views >= benchmark.p75) {
    return {
      category: 'distribution',
      tone: 'success',
      title: 'Vues au-dessus de la norme',
      diagnosis: `Cette publication fait mieux qu’au moins 75 % des vidéos ${platform.toLowerCase()} comparables au même âge.`,
      action: 'Prolonger sa diffusion tant que la courbe progresse et noter le sujet, le titre et l’image utilisés.',
    };
  }

  if (views < benchmark.p25) {
    const contentSignalsAreGood = retention != null
      && retention >= thresholds.good
      && engagement != null
      && engagement >= 0.02;
    return {
      category: 'distribution',
      tone: contentSignalsAreGood ? 'attention' : 'priority',
      title: contentSignalsAreGood ? 'Bon contenu, diffusion trop faible' : 'Vues sous la norme',
      diagnosis: contentSignalsAreGood
        ? 'Rétention et engagement sont bons, mais la vidéo reste dans le quart inférieur des publications comparables.'
        : 'La publication reste dans le quart inférieur des vidéos comparables au même âge.',
      action: contentSignalsAreGood
        ? packagingAction(platform)
        : 'Corriger d’abord le hook ou le CTA, puis relancer la publication avec un angle plus clair.',
    };
  }

  return {
    category: 'distribution',
    tone: 'info',
    title: 'Vues dans la norme',
    diagnosis: 'La courbe se situe dans la moitié centrale des vidéos comparables au même âge.',
    action: 'Prioriser le levier le plus faible entre rétention, commentaires et partages.',
  };
}

function retentionThresholds(duration: number | null, format: string | null): RetentionThresholds {
  if (format === 'REEL' || format === 'SHORT' || (duration != null && duration <= 60)) {
    return { weak: 0.4, good: 0.65, hookSeconds: 3 };
  }
  if (duration != null && duration <= 300) {
    return { weak: 0.3, good: 0.5, hookSeconds: 5 };
  }
  return { weak: 0.25, good: 0.4, hookSeconds: 10 };
}

function deriveRetention(avgWatchSeconds: number | null, duration: number | null): number | null {
  if (avgWatchSeconds == null || duration == null) return null;
  return Math.min(1, avgWatchSeconds / duration);
}

function deriveEngagement(
  views: number,
  likes: number | null,
  comments: number | null,
  shares: number | null,
): number | null {
  if (views <= 0 || (likes == null && comments == null && shares == null)) return null;
  return ((likes ?? 0) + (comments ?? 0) + (shares ?? 0)) / views;
}

function sharingAction(platform: string): string {
  if (platform === 'FACEBOOK') {
    return 'Demander explicitement le partage et diffuser la publication native dans 2–3 groupes réellement concernés, sans lien externe.';
  }
  return 'Ajouter une raison concrète de partager et formuler une invitation courte en fin de vidéo.';
}

function packagingAction(platform: string): string {
  if (platform === 'YOUTUBE') {
    return 'Tester un titre et une miniature plus explicites sans modifier la vidéo.';
  }
  if (platform === 'FACEBOOK') {
    return 'Repartager la publication native dans quelques groupes ciblés et renforcer la première image ou la première phrase.';
  }
  return 'Renforcer la première image et republier au moment où l’audience est la plus présente.';
}

function normalizedLabel(value: string | null | undefined, fallback: string): string {
  const label = String(value ?? '').trim().toUpperCase();
  return label || fallback;
}

function positiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function nonNegativeNumber(value: unknown): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function ratio(value: unknown): number | null {
  const n = nonNegativeNumber(value);
  return n == null ? null : Math.min(1, n);
}

function percent(value: number): string {
  const digits = value < 0.01 ? 2 : 1;
  return `${(value * 100).toFixed(digits).replace('.', ',')} %`;
}

function watchSuffix(seconds: number | null): string {
  return seconds == null ? '' : `, ${clock(seconds)} en moyenne`;
}

function watchPosition(seconds: number | null): string {
  return seconds == null ? 'la baisse de rétention' : clock(seconds);
}

function clock(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(rounded / 60);
  const rest = rounded % 60;
  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest} s`;
}
