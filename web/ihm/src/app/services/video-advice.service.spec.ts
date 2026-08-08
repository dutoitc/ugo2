import { buildPlatformVideoAdvice } from './video-advice.service';

describe('buildPlatformVideoAdvice', () => {
  it('signale le hook probable lorsque la rétention est faible', () => {
    const result = buildPlatformVideoAdvice({
      platform: 'FACEBOOK',
      durationSeconds: 240,
      views: 1_000,
      likes: 3,
      comments: 1,
      shares: 0,
      avgWatchRatio: 0.18,
      avgWatchSeconds: 43,
    });

    expect(result.items[0].title).toBe('Début à vérifier');
    expect(result.items[0].diagnosis).toContain('ne localise pas la chute');
    expect(result.items[1].title).toBe('Interaction à déclencher plus tôt');
  });

  it('oriente vers la fin et le CTA quand la rétention est bonne mais pas les interactions', () => {
    const result = buildPlatformVideoAdvice({
      platform: 'YOUTUBE',
      durationSeconds: 420,
      views: 2_000,
      likes: 5,
      comments: 1,
      shares: null,
      avgWatchRatio: 0.48,
      avgWatchSeconds: 202,
    });

    expect(result.items[0].title).toBe('Rétention solide');
    expect(result.items[1].title).toBe('Fin / CTA à renforcer');
    expect(result.items[1].action).toContain('3:22');
  });

  it('adapte les seuils et le hook aux formats courts', () => {
    const result = buildPlatformVideoAdvice({
      platform: 'FACEBOOK',
      format: 'REEL',
      durationSeconds: 45,
      views: 800,
      likes: 20,
      comments: 5,
      shares: 2,
      avgWatchRatio: 0.35,
    });

    expect(result.items[0].title).toBe('Début à vérifier');
    expect(result.items[0].action).toContain('3 premières secondes');
  });

  it('détecte un contenu solide qui manque surtout de diffusion', () => {
    const result = buildPlatformVideoAdvice({
      platform: 'YOUTUBE',
      durationSeconds: 360,
      views: 400,
      likes: 15,
      comments: 4,
      shares: 1,
      avgWatchRatio: 0.5,
      benchmark: { p25: 500, p75: 1_500, sampleSize: 20 },
    });

    expect(result.items[2].title).toBe('Bon contenu, diffusion trop faible');
    expect(result.items[2].action).toContain('titre et une miniature');
  });

  it('valorise une publication au-dessus des vidéos comparables', () => {
    const result = buildPlatformVideoAdvice({
      platform: 'FACEBOOK',
      views: 2_000,
      benchmark: { p25: 300, p75: 1_200, sampleSize: 15 },
    });

    expect(result.items[2].tone).toBe('success');
    expect(result.items[2].title).toBe('Vues au-dessus de la norme');
  });

  it('ne fabrique pas un diagnostic de rétention sans donnée', () => {
    const result = buildPlatformVideoAdvice({ platform: 'YOUTUBE', views: 50 });

    expect(result.sampleLimited).toBeTrue();
    expect(result.retentionRate).toBeNull();
    expect(result.items[0].title).toBe('Rétention indisponible');
  });
});
