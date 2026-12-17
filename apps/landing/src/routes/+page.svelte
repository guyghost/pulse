<script lang="ts">
  import { PUBLIC_CHROME_STORE_URL } from '$app/env/public';
  import { EXTENSION_SURFACE_FLAGS } from '@pulse/domain';

  const chromeStoreUrl =
    PUBLIC_CHROME_STORE_URL?.trim() ||
    'https://chromewebstore.google.com/detail/missionpulse/pagnhbllblepkbbcimbbmppdfkilnmma';
  const trackingLive = EXTENSION_SURFACE_FLAGS.applications;
  const canonicalUrl = 'https://www.missionpulse.app/';
  const socialImageUrl = 'https://www.missionpulse.app/og-image.png';
  const metaTitle = 'MissionPulse — 4 plateformes freelance, 1 seul feed dans Chrome';
  const socialTitle = 'MissionPulse — 4 plateformes. 1 seul feed.';
  const socialDescription =
    'Free-Work, LeHibou, Hiway et Cherry Pick réunis dans un feed Chrome classé de A à F selon ta stack, ton TJM et ton mode de travail. Gratuit, sans compte, local par défaut.';

  const platforms = [
    { name: 'Free-Work', logo: '/logos/free-work.png' },
    { name: 'LeHibou', logo: '/logos/lehibou.png' },
    { name: 'Hiway', logo: '/logos/hiway.png' },
    { name: 'Cherry Pick', logo: '/logos/cherry-pick.png' },
  ];

  // Progressive enhancement: below-the-fold sections are hidden by JavaScript only
  // once the observer is ready, then revealed before they enter the viewport, so
  // content never disappears after becoming visible. Without JS everything stays visible.
  $effect(() => {
    if (
      typeof IntersectionObserver !== 'function' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          target.classList.remove('reveal-pending');
          target.classList.add('reveal-in');
          observer.unobserve(target);
        }
      },
      { rootMargin: '0px 0px 120px 0px' }
    );

    const pending = Array.from(
      document.querySelectorAll<HTMLElement>('.home section > .wrap')
    ).filter((element) => element.getBoundingClientRect().top >= window.innerHeight);

    function revealNow(event: Event) {
      const element = event.currentTarget as HTMLElement;
      element.classList.remove('reveal-pending', 'reveal-in');
      observer.unobserve(element);
    }

    // Reveal pending sections that are on screen but were not caught by the observer
    // (scroll restoration after hydration, in-page anchor jumps).
    function revealPendingInView() {
      for (const element of pending) {
        if (!element.classList.contains('reveal-pending')) continue;
        const rect = element.getBoundingClientRect();
        if (rect.top < window.innerHeight + 120 && rect.bottom > 0) {
          element.classList.remove('reveal-pending');
          element.classList.add('reveal-in');
          observer.unobserve(element);
        }
      }
    }

    for (const element of pending) {
      element.classList.add('reveal-pending');
      element.addEventListener('focusin', revealNow, { once: true });
      observer.observe(element);
    }

    window.addEventListener('scroll', revealPendingInView, { passive: true });
    window.addEventListener('hashchange', revealPendingInView);
    const frame = requestAnimationFrame(revealPendingInView);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', revealPendingInView);
      window.removeEventListener('hashchange', revealPendingInView);
      for (const element of pending) {
        element.removeEventListener('focusin', revealNow);
        element.classList.remove('reveal-pending', 'reveal-in');
      }
    };
  });
</script>

<svelte:head>
  <title>{metaTitle}</title>
  <meta name="title" content={metaTitle} />
  <meta name="description" content={socialDescription} />
  <meta
    name="keywords"
    content="missions freelance java, mission freelance spring boot, TJM développeur freelance, Free-Work LeHibou alternative, extension Chrome freelance, radar missions tech"
  />
  <meta name="author" content="MissionPulse" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href={canonicalUrl} />

  <!-- Open Graph / Facebook -->
  <meta property="og:type" content="website" />
  <meta property="og:url" content={canonicalUrl} />
  <meta property="og:title" content={socialTitle} />
  <meta property="og:description" content={socialDescription} />
  <meta property="og:image" content={socialImageUrl} />
  <meta property="og:image:secure_url" content={socialImageUrl} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content={socialTitle} />
  <meta property="og:locale" content="fr_FR" />
  <meta property="og:site_name" content="MissionPulse" />

  <!-- Twitter -->
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:url" content={canonicalUrl} />
  <meta name="twitter:title" content={metaTitle} />
  <meta name="twitter:description" content={socialDescription} />
  <meta name="twitter:image" content={socialImageUrl} />
  <meta name="twitter:image:alt" content={socialTitle} />
</svelte:head>

{#snippet installLink()}
  <a class="action primary" href={chromeStoreUrl} data-primary-cta>Ajouter à Chrome — gratuit</a>
{/snippet}

{#snippet panel(file: string, alt: string)}
  <figure class="shot">
    <img src="/captures/{file}.png" {alt} width="840" height="1322" loading="lazy" />
    <figcaption>Capture réelle · Données d'exemple</figcaption>
  </figure>
{/snippet}

<div class="home">
  <a href="#hero" class="skip-link">Aller au contenu</a>
  <nav aria-label="Navigation principale">
    <div class="wrap">
      <a class="brand" href="/">
        <img src="/logos/missionpulse.png" alt="" width="28" height="28" />MissionPulse
      </a>
      <ul>
        <li><a href="#fonctionnement">Fonctionnement</a></li>
        <li><a href="#confidentialite">Confidentialité</a></li>
        <li><a href="#questions">Questions</a></li>
      </ul>
      <a class="action primary" href={chromeStoreUrl}>Ajouter à Chrome</a>
    </div>
  </nav>

  <main>
    <section class="hero" id="hero">
      <div class="wrap">
        <div class="intro">
          <p class="eyebrow">Extension Chrome gratuite · Freelance tech</p>
          <h1>4 plateformes.<br /> 1 seul feed.</h1>
          <p class="lede">
            Free-Work, LeHibou, Hiway et Cherry Pick réunis dans un feed classé selon ta stack, ton
            TJM et ton mode de travail. Sans compte.
          </p>
          <div class="actions">
            {@render installLink()}
            <a class="action secondary" href="#fonctionnement">Voir comment ça marche</a>
          </div>
          <p class="fine">Par défaut, tes données restent dans ton navigateur.</p>
        </div>
        <figure class="stage">
          <div class="browser">
            <div class="bar" aria-hidden="true"><i></i><i></i><i></i><span></span></div>
            <div class="viewport">
              <div class="page" aria-hidden="true">
                <i></i><i></i><i></i><i></i><i></i><i></i>
              </div>
              <img
                src="/captures/01b-feed-scrolled.png"
                width="840"
                height="1322"
                fetchpriority="high"
                alt="Missions LeHibou et Hiway notées A dans le panneau latéral de Chrome"
              />
            </div>
          </div>
          <figcaption>Capture réelle · Données d'exemple</figcaption>
        </figure>
      </div>
    </section>

    <section id="platforms" aria-label="Sources">
      <div class="wrap">
        <p>Les missions de tes 4 plateformes, scannées depuis tes sessions Chrome existantes.</p>
        <ul>
          {#each platforms as platform (platform.name)}
            <li>
              <img src={platform.logo} alt="" width="30" height="30" loading="lazy" />
              {platform.name}
            </li>
          {/each}
        </ul>
      </div>
    </section>

    <section class="feature" id="score">
      <div class="wrap" id="features">
        <div>
          <p class="kicker">Score</p>
          <h2>Le score explique.<br /> Tu décides.</h2>
          <p>
            Chaque mission reçoit une note de A à F selon ta stack, ton TJM et ton mode de travail.
            « Pourquoi cette note ? » détaille les critères qui pèsent. La décision reste la tienne.
          </p>
          <ul>
            <li>Note lisible d'un coup d'œil, de A à F</li>
            <li>Points forts et limites détaillés</li>
            <li>Ouverture directe sur la plateforme d'origine</li>
          </ul>
        </div>
        {@render panel(
          '02-mission-detail',
          'Détail d’une mission React avec sa note A, son TJM et sa plateforme d’origine'
        )}
      </div>
    </section>

    <section class="feature reverse" id="profil">
      <div class="wrap">
        <div>
          <p class="kicker">Profil</p>
          <h2>Ton profil,<br /> ton classement.</h2>
          <p>
            Indique ta stack, ton TJM minimum et tes préférences de télétravail. Le feed se
            réordonne selon tes critères, pas selon l'ordre d'une plateforme.
          </p>
        </div>
        {@render panel(
          '03-filters-settings',
          'Profil freelance avec la stack React, le TJM minimum et le mode hybride'
        )}
      </div>
    </section>

    <section class="feature" id="alertes">
      <div class="wrap">
        <div>
          <p class="kicker">Alertes</p>
          <h2>Tes alertes,<br /> tes critères.</h2>
          <p>
            Choisis une note minimale, un TJM et des stacks requises. Dès qu'une mission correspond,
            Chrome te prévient par notification et badge sur l'icône — sans e-mail ni compte.
          </p>
          <ul>
            <li>Notification Chrome et badge sur l'icône</li>
            <li>Résumé quotidien à 9 h en notification Chrome</li>
            <li>Mise en pause en un clic</li>
          </ul>
        </div>
        {@render panel(
          '04-alerts',
          'Réglages des alertes avec une note minimale B et une pause temporaire'
        )}
      </div>
    </section>

    {#if trackingLive}
      <section class="feature reverse tracking-section" id="suivi">
        <div class="wrap">
          <div>
            <p class="kicker">Suivi</p>
            <h2 id="suivi-title">De la mission<br /> à la candidature.</h2>
            <p>
              Suis chaque opportunité sans tableur parallèle : passe une mission en suivi, note ton
              avancement et retrouve toutes tes candidatures au même endroit.
            </p>
          </div>
          <figure class="tracking">
            <div class="tracking-pair">
              <figure class="tracking-half">
                <div class="shot tracking-shot">
                  <img
                    src="/captures/suivi-candidatures-dossier.png"
                    width="840"
                    height="1800"
                    loading="lazy"
                    alt="Dossier de candidature envoyée, relance planifiée et historique des décisions"
                  />
                </div>
                <figcaption>Données d'exemple</figcaption>
              </figure>
              <figure class="tracking-half">
                <div class="shot tracking-shot">
                  <img
                    src="/captures/suivi-candidatures-avancement.png"
                    width="840"
                    height="1806"
                    loading="lazy"
                    alt="Activité, étapes et avancement des candidatures, avec le tableau des dossiers"
                  />
                </div>
                <figcaption>Données d'exemple</figcaption>
              </figure>
            </div>
          </figure>
        </div>
      </section>
    {/if}

    <section class="steps" id="fonctionnement">
      <div class="wrap" id="how-it-works">
        <p class="kicker">Fonctionnement</p>
        <h2>Prêt en trois étapes.</h2>
        <ol>
          <li>
            <h3>Ajoute l'extension</h3>
            <p>Depuis le Chrome Web Store. Aucun compte à créer.</p>
          </li>
          <li>
            <h3>Règle ton profil</h3>
            <p>Stack, TJM minimum, télétravail. Modifiable à tout moment.</p>
          </li>
          <li>
            <h3>Ouvre le panneau</h3>
            <p>
              Reste connecté normalement à tes plateformes. MissionPulse scanne et classe les
              missions.
            </p>
          </li>
        </ol>
      </div>
    </section>

    <section class="privacy" id="confidentialite">
      <div class="wrap">
        <h2>Par défaut,<br /> tout reste en local.</h2>
        <p class="lede">Tes missions, ton profil et tes réglages restent dans ton navigateur.</p>
        <div class="privacy-grid">
          <div>
            <h3>Sans compte</h3>
            <p>
              Pas d'inscription. MissionPulse s'appuie sur tes sessions ouvertes dans Chrome, sans
              enregistrer tes identifiants.
            </p>
          </div>
          <div>
            <h3>Dans ton navigateur</h3>
            <p>Scan, classement et stockage s'exécutent dans Chrome, sur ton ordinateur.</p>
          </div>
          <div>
            <h3>Tes données, tes fichiers</h3>
            <p>
              Exporte tes données en JSON, CSV ou Markdown, et sauvegarde-les en local quand tu
              veux.
            </p>
          </div>
        </div>
        <p class="exception">
          <strong>Une exception, clairement indiquée :</strong> si tu actives la classification par IA
          avec ta propre clé Vercel AI Gateway, seuls le titre, les technologies, le mode de travail et
          la description de l'annonce sont envoyés à ce service, sans conservation côté fournisseur (la
          description d'une annonce peut toutefois mentionner un tarif ou un lieu). Ton profil, tes cookies,
          ton TJM et ta localisation ne sont jamais transmis.
        </p>
        <a href="/privacy">Lire la politique de confidentialité ›</a>
      </div>
    </section>

    <section class="faq" id="questions">
      <div class="wrap">
        <h2>Questions<br /> fréquentes</h2>
        <dl>
          <dt>MissionPulse est-il gratuit ?</dt>
          <dd>Oui. L'extension est gratuite et ne demande ni compte ni paiement.</dd>
          <dt>L'IA choisit-elle les missions à ma place ?</dt>
          <dd>
            Non. La note de A à F t'aide à trier vite, avec son explication critère par critère.
            C'est toi qui décides.
          </dd>
          <dt>Dois-je donner mes identifiants ?</dt>
          <dd>
            Non. Tu te connectes normalement aux plateformes dans Chrome ; l'extension n'enregistre
            aucun mot de passe.
          </dd>
          <dt>Quels navigateurs sont compatibles ?</dt>
          <dd>Google Chrome (version 114 ou ultérieure).</dd>
        </dl>
      </div>
    </section>

    <section class="final" id="install">
      <div class="wrap">
        <h2>4 plateformes. 1 seul feed.</h2>
        <div class="actions">{@render installLink()}</div>
        <p class="fine">Open source · Licence MIT</p>
      </div>
    </section>
  </main>
  <footer>
    <div class="wrap">
      <span class="brand">
        <img
          src="/logos/missionpulse.png"
          alt=""
          width="22"
          height="22"
          loading="lazy"
        />MissionPulse
      </span>
      <a href="/privacy">Confidentialité</a>
      <a href="https://github.com/guyghost/pulse" target="_blank" rel="noopener noreferrer">
        GitHub
      </a>
      <a href="mailto:contact@missionpulse.app">Contact</a>
      <span class="copyright">© 2026 Lukaya</span>
    </div>
  </footer>
</div>

<style>
  .home {
    --ink: #0c0a09;
    --ink2: #44403c;
    --muted: #57534d;
    --line: #e2e0dd;
    --alt: #f5f5f4;
    --blue: #0b64e9;
    --blue-ink: #0a56c9;
    font-family: Geist, Inter, sans-serif;
    color: var(--ink);
    background: white;
    color-scheme: light;
    font-size: 17px;
    line-height: 1.55;
  }
  h1,
  h2,
  h3,
  p {
    color: inherit;
  }
  h3 {
    line-height: inherit;
    font-weight: 700;
  }
  ul {
    list-style: none;
  }
  .wrap {
    max-width: 1120px;
    scroll-margin-top: 80px;
    margin: 0 auto;
    padding: 0 40px;
  }
  a,
  a:hover {
    color: inherit;
    text-decoration: none;
  }
  .skip-link,
  .skip-link:hover {
    color: var(--color-surface-white);
  }
  .action {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: 10px;
    min-height: 48px;
    padding: 0 22px;
    border-radius: 999px;
    font-weight: 600;
    font-size: 16px;
  }
  .primary {
    background: var(--blue);
    color: #fff;
  }
  .primary:hover {
    background: var(--blue-ink);
    color: #fff;
  }
  a:hover:not(.primary) {
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .secondary {
    color: var(--blue-ink);
  }
  .secondary::after {
    content: '›';
    font-size: 20px;
    line-height: 1;
  }
  nav {
    position: sticky;
    top: 0;
    background: rgba(255, 255, 255, 0.96);
    border-bottom: 1px solid var(--line);
    z-index: 5;
  }
  nav .wrap {
    display: flex;
    align-items: center;
    min-height: 64px;
    gap: 32px;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 700;
    font-size: 18px;
    letter-spacing: -0.01em;
  }
  .brand img {
    border-radius: 7px;
  }
  nav ul {
    display: flex;
    gap: 28px;
    margin-left: auto;
    font-size: 15px;
    color: var(--ink2);
  }
  nav .action {
    min-height: 38px;
    font-size: 14px;
    padding: 0 16px;
  }
  .hero {
    padding: 88px 0 0;
    text-align: center;
  }
  .eyebrow {
    font-size: 14px;
    font-weight: 600;
    color: var(--muted);
    letter-spacing: 0.02em;
  }
  h1 {
    font-size: clamp(44px, 8vw, 76px);
    line-height: 1.04;
    letter-spacing: -0.035em;
    font-weight: 700;
    margin: 18px auto 22px;
    max-width: 900px;
  }
  .lede {
    font-size: 21px;
    line-height: 1.5;
    color: var(--ink2);
    max-width: 660px;
    margin: 0 auto;
  }
  .actions {
    display: flex;
    gap: 16px;
    justify-content: center;
    margin: 34px 0 14px;
    align-items: center;
  }
  .fine {
    font-size: 14px;
    color: var(--muted);
  }
  .stage {
    margin: 56px auto 0;
    position: relative;
    max-width: 1000px;
    height: 560px;
    background: var(--alt);
    border-radius: 28px 28px 0 0;
    overflow: hidden;
    border: 1px solid var(--line);
    border-bottom: 0;
  }
  .browser {
    position: absolute;
    left: 40px;
    right: 40px;
    top: 40px;
    bottom: 0;
    background: #fff;
    border-radius: 14px 14px 0 0;
    border: 1px solid var(--line);
    border-bottom: 0;
    display: flex;
    flex-direction: column;
  }
  .bar {
    height: 25px;
    flex-shrink: 0;
    border-bottom: 1px solid var(--line);
    display: flex;
    align-items: center;
    padding: 0 14px;
    gap: 7px;
  }
  .bar i {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: #dcdad7;
    display: block;
  }
  .bar span {
    margin-left: 18px;
    height: 24px;
    flex: 0 0 340px;
    border-radius: 7px;
    background: var(--alt);
  }
  .viewport {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .page {
    flex: 1;
    padding: 28px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .page i {
    display: block;
    height: 12px;
    border-radius: 6px;
    background: #efeeec;
  }
  .page i:nth-child(1) {
    width: 60%;
  }
  .page i:nth-child(2) {
    width: 85%;
  }
  .page i:nth-child(3) {
    width: 72%;
  }
  .page i:nth-child(4) {
    width: 40%;
    margin-top: 18px;
  }
  .page i:nth-child(5) {
    width: 78%;
  }
  .page i:nth-child(6) {
    width: 66%;
  }
  .viewport img {
    width: 420px;
    align-self: flex-start;
    border-left: 1px solid var(--line);
  }

  .stage figcaption,
  .shot figcaption {
    position: absolute;
    right: 52px;
    bottom: 14px;
    font-size: 12px;
    color: var(--muted);
    background: #fff;
    border: 1px solid var(--line);
    padding: 3px 10px;
    border-radius: 999px;
  }
  #platforms {
    border-top: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
    padding: 30px 0;
  }
  #platforms .wrap {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  #platforms p {
    font-size: 15px;
    color: var(--muted);
    max-width: 260px;
  }
  #platforms ul {
    display: flex;
    gap: 44px;
  }
  #platforms li {
    display: flex;
    align-items: center;
    gap: 10px;
    font-weight: 600;
    font-size: 17px;
  }
  #platforms ul img {
    width: 30px;
    height: 30px;
    object-fit: contain;
  }
  .feature,
  .steps,
  .privacy,
  .faq,
  .final {
    padding: 120px 0;
  }
  .feature.reverse {
    background: var(--alt);
  }
  .feature .wrap {
    display: grid;
    grid-template-columns: 1fr min(40vw, 420px);
    gap: clamp(36px, 28vw - 218px, 96px);
    align-items: center;
  }
  .feature.reverse .wrap {
    grid-template-columns: min(40vw, 420px) 1fr;
  }
  .reverse .wrap > div {
    order: 2;
  }
  .kicker {
    font-size: 14px;
    font-weight: 600;
    color: var(--blue-ink);
    margin-bottom: 14px;
  }
  h2 {
    font-size: clamp(34px, 4.3vw, 48px);
    line-height: 1.08;
    letter-spacing: -0.03em;
    font-weight: 700;
    margin-bottom: 20px;
  }
  .feature h2 + p {
    font-size: 19px;
    color: var(--ink2);
    max-width: 520px;
  }
  .feature ul {
    margin-top: 26px;
    display: grid;
    gap: 12px;
    font-size: 16px;
    color: var(--ink2);
  }
  .feature li {
    padding-left: 26px;
    position: relative;
  }
  .feature li::before {
    content: '';
    position: absolute;
    left: 2px;
    top: 9px;
    width: 12px;
    height: 7px;
    border-left: 2px solid var(--blue);
    border-bottom: 2px solid var(--blue);
    transform: rotate(-45deg);
  }
  .shot {
    position: relative;
    width: 100%;
    aspect-ratio: 3/4;
    border-radius: 20px;
    overflow: hidden;
    border: 1px solid var(--line);
    background: #fff;
    box-shadow:
      0 1px 2px rgba(12, 10, 9, 0.04),
      0 18px 40px -24px rgba(12, 10, 9, 0.18);
  }
  .shot img {
    width: 100%;
    height: auto;
  }
  .shot figcaption {
    right: 12px;
    bottom: 12px;
  }
  .tracking-pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    align-items: start;
  }
  .tracking-shot {
    aspect-ratio: auto;
  }
  .tracking-shot img {
    display: block;
  }
  .tracking-section .wrap {
    grid-template-columns: minmax(0, 1fr) minmax(0, 640px);
  }
  .tracking-section.reverse .wrap {
    grid-template-columns: minmax(0, 640px) minmax(0, 1fr);
  }
  .tracking-half {
    margin: 0;
    min-width: 0;
  }
  .tracking figcaption {
    margin-top: 10px;
    color: var(--muted);
    font-size: 14px;
    text-align: center;
  }
  .steps {
    text-align: center;
  }
  .steps ol {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 28px;
    margin-top: 56px;
    text-align: left;
  }
  .steps li {
    border-top: 1px solid var(--ink);
    padding-top: 22px;
  }
  .steps li::before {
    content: counter(list-item);
    display: block;
    font-size: 14px;
    font-weight: 600;
    color: var(--muted);
  }
  .steps h3 {
    font-size: 22px;
    letter-spacing: -0.01em;
    margin: 8px 0;
  }
  .steps li p {
    font-size: 16px;
    color: var(--ink2);
  }
  .privacy {
    background: var(--ink);
    color: var(--alt);
  }
  .privacy h2 {
    color: #fff;
  }
  .privacy .lede {
    color: #d6d3d1;
    margin: 0;
  }
  .privacy-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 40px;
    margin-top: 56px;
  }
  .privacy-grid h3 {
    font-size: 20px;
    margin-bottom: 8px;
    color: #fff;
  }
  .privacy-grid p {
    font-size: 16px;
    color: #d6d3d1;
  }
  .exception {
    margin-top: 48px;
    padding: 18px 20px;
    border: 1px solid #3a3633;
    border-radius: 14px;
    font-size: 15px;
    color: #e7e5e4;
    max-width: 820px;
  }
  .exception strong {
    color: #fff;
  }
  .privacy a {
    display: inline-block;
    margin-top: 22px;
    color: #93c5fd;
    font-weight: 600;
  }
  .faq .wrap {
    display: grid;
    grid-template-columns: min(32vw, 360px) 1fr;
    gap: min(7vw, 80px);
  }
  .faq dl {
    border-top: 1px solid var(--line);
  }
  .faq dt {
    font-weight: 600;
    font-size: 19px;
    padding: 22px 0 6px;
  }
  .faq dd {
    color: var(--ink2);
    font-size: 16px;
    padding-bottom: 22px;
    border-bottom: 1px solid var(--line);
  }
  .final {
    background: var(--alt);
    text-align: center;
  }
  .final h2 {
    font-size: clamp(38px, 6vw, 56px);
  }
  footer {
    padding: 36px 0;
    font-size: 14px;
    color: var(--muted);
    border-top: 1px solid var(--line);
  }
  footer .wrap {
    display: flex;
    gap: 28px;
    align-items: center;
  }
  footer .copyright {
    margin-left: auto;
  }
  footer .brand {
    font-size: 15px;
  }
  a:focus-visible {
    outline: 3px solid var(--blue);
    outline-offset: 4px;
  }
  .privacy a:focus-visible {
    outline-color: #93c5fd;
  }
  @media (scripting: enabled) and (prefers-reduced-motion: no-preference) {
    .intro {
      animation: enter 0.6s ease;
    }
    :global(.reveal-pending) {
      opacity: 0;
      transform: translateY(20px);
    }
    :global(.reveal-in) {
      animation: enter 0.6s ease-out;
    }
    @keyframes enter {
      from {
        opacity: 0;
        transform: translateY(20px);
      }
    }
  }
  @media print {
    :global(.reveal-pending) {
      opacity: 1;
      transform: none;
    }
  }
  @media (max-width: 1000px) {
    #platforms .wrap {
      gap: 20px;
    }
    #platforms ul {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px 28px;
    }
  }
  @media (max-width: 850px) {
    nav ul {
      display: none;
    }
    nav .action {
      margin-left: auto;
    }
    .wrap {
      padding: 0 20px;
    }
    .feature .wrap,
    .feature.reverse .wrap {
      grid-template-columns: 100%;
      gap: 36px;
    }
    .reverse .wrap > div {
      order: 0;
    }
    .shot {
      width: min(100%, 420px);
      margin: 0 auto;
    }
    .tracking {
      width: min(100%, 640px);
      margin: 0 auto;
    }
    .faq .wrap {
      grid-template-columns: 1fr;
      gap: 24px;
    }
    .steps ol,
    .privacy-grid {
      grid-template-columns: 1fr;
      gap: 28px;
    }
    footer .wrap {
      flex-wrap: wrap;
      gap: 14px 22px;
    }
    .feature,
    .steps,
    .privacy,
    .faq,
    .final {
      padding: 72px 0;
    }
  }
  @media (max-width: 639px) {
    .tracking-pair {
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
    }
    .tracking,
    .tracking-shot {
      width: 100%;
      max-width: none;
      margin: 0;
    }
    .shot.tracking-shot {
      aspect-ratio: auto;
    }
  }
  @media (max-width: 600px) {
    .home {
      font-size: 16px;
    }
    nav .wrap {
      gap: 8px;
    }
    .hero {
      padding-top: 48px;
    }
    h1 {
      font-size: min(11.3vw, 44px);
      margin: 14px auto 16px;
    }
    .lede {
      text-wrap: balance;
      font-size: 18px;
    }
    .actions {
      flex-direction: column;
      gap: 10px;
      margin: 26px 0 10px;
    }
    .actions .primary {
      width: 100%;
    }
    .stage {
      margin-top: 36px;
      height: min(133.34vw, 520px);
      border-radius: 22px 22px 0 0;
      max-width: 462px;
    }
    .browser {
      left: 20px;
      right: 20px;
      top: 24px;
      border-radius: 12px 12px 0 0;
    }
    .bar span {
      flex: 1;
      min-width: 0;
    }
    .page {
      display: none;
    }
    .page i:nth-child(1) {
      width: 60%;
    }
    .page i:nth-child(2) {
      width: 85%;
    }
    .page i:nth-child(3) {
      width: 72%;
    }
    .page i:nth-child(4) {
      width: 40%;
      margin-top: 18px;
    }
    .page i:nth-child(5) {
      width: 78%;
    }
    .page i:nth-child(6) {
      width: 66%;
    }
    .viewport img {
      width: 100%;
      border-left: 0;
    }
    .stage figcaption {
      right: 30px;
    }
    #platforms .wrap {
      flex-direction: column;
      align-items: flex-start;
      gap: 18px;
    }

    h2 {
      font-size: 34px;
    }
    .feature h2 + p {
      font-size: 17px;
    }
    .shot {
      aspect-ratio: 35/47;
    }
    .shot.tracking-shot {
      aspect-ratio: auto;
    }

    .final h2 {
      text-wrap: balance;
      font-size: 38px;
    }
  }
  @media (max-width: 365px) {
    nav .brand {
      gap: 6px;
      font-size: 16px;
    }
    nav .action {
      padding: 0 10px;
      font-size: 13px;
    }
    nav .wrap {
      padding: 0 12px;
    }
    #platforms ul {
      gap: 16px;
    }
    #platforms li {
      font-size: 15px;
      gap: 6px;
    }
    h2 {
      font-size: 30px;
    }
  }
</style>
