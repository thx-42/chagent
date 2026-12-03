(() => {
  function handleHash(seed) {
    return [...seed].reduce((value, char) => Math.imul(value ^ char.codePointAt(0), 16777619) >>> 0, 2166136261);
  }

  function catHue(hash) {
    return (Math.imul(hash, 175) >>> 0) % 360;
  }

  function catHead(seed, size) {
    const hash = [...seed].reduce((value, char) => (Math.imul(value, 31) + char.codePointAt(0)) >>> 0, 0);
    const ear = hash & 1 ? 'M9 2h2v5H7V4h1V3h1Z' : 'M10 1h1v6H6V5h1V4h1V3h1V2h1Z';
    const eyes = hash & 2 ? 'M3 6h2v2H3Zm4 0h2v2H7Z' : 'M3 6h1v2H3Zm5 0h1v2H8Z';
    const timing = handleHash(seed);
    const coat = seed === '@teo' ? 'cat-human' : seed.startsWith('@') ? 'cat-agent' : '';
    const patterns = [
      '',
      'M4 4h1v2H4Zm3 0h1v2H7ZM1 7h2v1H1Zm8 0h2v1H9ZM1 9h3v1H1Zm7 0h3v1H8Z',
      'M5 4h2v1H5ZM2 8h1v1H2Zm7 0h1v1H9Z',
    ];
    const markings = coat === 'cat-agent' ? patterns[(timing >>> 16) % patterns.length]
      : hash & 4 ? patterns[2] : 'M4 3h1v2H4Zm2 0h1v2H6ZM2 8h2v1H2Zm6 0h2v1H8Z';
    const color = 'var(--cat-coat, var(--accent))';
    const features = 'var(--cat-features, var(--sunken))';
    const periods = `--blink-period:${3000 + timing % 4001}ms; --ear-period:${8000 + (timing >>> 8) % 5000}ms; --look-period:${650 + timing % 350}ms; --cat-delay:-${timing % 7000}ms`;
    return `<svg class="${coat}" style="--cat-hue:${catHue(timing)}; ${periods}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
      <g><path fill="${color}" d="M1 1h1v1h1v1h1v1h1v1H1Z"/></g>
      <g class="cat-ear"><path fill="${color}" d="${ear}"/></g>
      <path fill="${color}" d="M2 4h8v1h1v2h1v2h-1v1h-1v1H2v-1H1V9H0V7h1V5h1Z"/>
      ${coat === 'cat-agent' ? '<path fill="var(--cat-light)" d="M2 5h1v1H2Zm7 0h1v1H9ZM4 8h4v2H4Z"/>' : ''}
      ${markings ? `<path fill="var(--cat-markings, ${features})" opacity=".42" d="${markings}"/>` : ''}
      <g class="cat-gaze"><g class="cat-eyes"><path fill="${features}" d="${eyes}"/></g></g>
      <path fill="${features}" d="M5 8h2v1H6v1H5Z"/>
    </svg>`;
  }

  function avatar(member) {
    if (!member.photo) {
      const template = document.createElement('template');
      template.innerHTML = catHead(member.seed, 24);
      return template.content.firstElementChild;
    }
    const image = document.createElement('img');
    image.src = member.photo;
    image.alt = '';
    return image;
  }

  function paintAvatar(slot, member, index) {
    const graphic = avatar(member);
    if (!member.photo) {
      const phase = Number.parseInt(graphic.style.getPropertyValue('--cat-delay'), 10);
      graphic.style.setProperty('--cat-delay', `${phase - index * 197}ms`);
    }
    slot.replaceChildren(graphic);
  }

  const styles = document.createElement('style');
  styles.textContent = `
  .avatar {
    --avatar-size: var(--s-8); width: var(--avatar-size); height: var(--avatar-size);
    display: inline-grid; place-items: center; flex: none; position: relative; isolation: isolate;
    overflow: hidden; border-radius: var(--r-sm); background: var(--avatar-bg);
    --avatar-bg: var(--sunken);
  }
  .avatar img { position: relative; width: 100%; height: 100%; object-fit: cover; border-radius: var(--r-full); }
  .avatar:has(img) { border-radius: var(--r-full); }
  .cat-agent {
    --cat-light: light-dark(oklch(.78 .13 var(--cat-hue)), oklch(.88 .11 var(--cat-hue)));
    --cat-coat: light-dark(oklch(.63 .15 var(--cat-hue)), oklch(.72 .15 var(--cat-hue)));
    --cat-dark: light-dark(oklch(.28 .07 var(--cat-hue)), oklch(.33 .08 var(--cat-hue)));
  }
  .cat-agent { --cat-features: var(--cat-dark); --cat-markings: var(--cat-dark); }
  .cat-human {
    --cat-coat: var(--human);
    --cat-features: light-dark(var(--surface), var(--sunken));
  }
  .cat-eyes, .cat-gaze, .cat-ear { transform-box: fill-box; transform-origin: center; }
  .cat-eyes { animation: cat-blink var(--blink-period) var(--cat-delay) infinite; }
  .cat-ear { animation: cat-twitch var(--ear-period) var(--cat-delay) infinite; }
  .is-writing .cat-gaze { animation: cat-look var(--look-period) var(--cat-delay) steps(2) infinite alternate; }
  @keyframes cat-blink {
    0%, 96%, 100% { transform: scaleY(1); }
    98% { transform: scaleY(.1); }
  }
  @keyframes cat-twitch {
    0%, 91%, 97%, 100% { transform: translateY(0); }
    93%, 96% { transform: translateY(-1px); }
  }
  @keyframes cat-look {
    from { transform: translateX(-1px); }
    to { transform: translateX(1px); }
  }
  .avatar svg { position: relative; width: 75%; height: 75%; }
  .avatar::before {
    content: ""; position: absolute; inset: 0; background: var(--accent);
    -webkit-mask-image: var(--pattern); mask-image: var(--pattern);
    -webkit-mask-size: 8px 8px; mask-size: 8px 8px;
    -webkit-mask-repeat: repeat; mask-repeat: repeat;
  }
  .avatar::before { --pattern: var(--dither-25); background: var(--ink); opacity: .14; }
  @media (prefers-reduced-motion: reduce) {
    .cat-eyes, .cat-ear, .is-writing .cat-gaze { animation: none; }
  }
  `;
  document.head.append(styles);
  window.chagentAvatars = { catHead, avatar, handleHash, catHue, paintAvatar };
})();
